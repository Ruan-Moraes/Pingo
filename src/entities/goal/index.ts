import {
  syncDailySummaryWorkouts,
  type WorkoutCompletionCriteria,
} from '@/entities/workout-session';
import { getDb, type SqlDatabasePort } from '@/shared/db/client';
import { generateId } from '@/shared/lib/id';
import {
  addDaysToDateKey,
  fromCalendarDateKey,
  toCalendarDateKey,
} from '@/shared/lib/logicalDate';

export type WorkoutGoalType =
  | 'WEEKLY_SESSIONS'
  | 'DAILY_SESSIONS'
  | 'WEEKLY_MINUTES'
  | 'DAILY_MINUTES';

export interface WorkoutGoalConfig {
  id: string;
  effectiveFromDate: string;
  goalType: WorkoutGoalType;
  targetValue: number;
  completionCriteria: WorkoutCompletionCriteria;
  minValidMinutes: number;
  /** Bitmask `0..127` where bit `0` = Sunday (`1`), bit `1` = Monday (`2`), ..., bit `6` = Saturday (`64`). */
  restDaysMask: number;
}

export interface CalendarDaySummary {
  logicalDate: string;
  hydrationBaseGoalMl: number;
  hydrationWorkoutBonusMl: number;
  hydrationConsumedMl: number;
  hydrationGoalMet: boolean;
  workoutSessionsCount: number;
  workoutValidSessionsCount: number;
  workoutActiveMs: number;
  workoutDayStatus: 'NONE' | 'PARTIAL' | 'MET' | 'REST_DAY';
  isManualRestDay: boolean;
}

export interface StreaksSummary {
  hydrationCurrentStreak: number;
  hydrationBestStreak: number;
  workoutCurrentStreak: number;
  workoutBestStreak: number;
}

export interface PeriodAnalytics {
  period: '7d' | '30d' | '12m';
  avgDailyWaterMl: number;
  prevAvgDailyWaterMl: number;
  waterDeltaPct: number;
  totalWorkoutMinutes: number;
  prevTotalWorkoutMinutes: number;
  workoutSessionsCompleted: number;
  hydrationCompliancePct: number;
  avgWaterOnWorkoutDaysMl: number;
  avgWaterOnNonWorkoutDaysMl: number;
  series: {
    label: string;
    dateKey: string;
    waterMl: number;
    waterGoalMl: number;
    workoutMinutes: number;
  }[];
}

export function getActiveWorkoutGoal(
  logicalDate: string,
  db: SqlDatabasePort = getDb(),
): WorkoutGoalConfig {
  const r = db.getFirstSync<Record<string, unknown>>(
    `SELECT * FROM workout_goals
     WHERE effective_from_date <= ?
     ORDER BY effective_from_date DESC
     LIMIT 1;`,
    [logicalDate],
  );
  if (!r) {
    return {
      id: 'default',
      effectiveFromDate: '2000-01-01',
      goalType: 'WEEKLY_SESSIONS',
      targetValue: 4,
      completionCriteria: 'PCT_80',
      minValidMinutes: 15,
      restDaysMask: 1, // Sunday default rest
    };
  }
  return {
    id: String(r.id),
    effectiveFromDate: String(r.effective_from_date),
    goalType: (r.goal_type as WorkoutGoalType) ?? 'WEEKLY_SESSIONS',
    targetValue: Number(r.target_value ?? 4),
    completionCriteria: (r.completion_criteria as WorkoutCompletionCriteria) ?? 'PCT_80',
    minValidMinutes: Number(r.min_valid_minutes ?? 15),
    restDaysMask: Number(r.rest_days_mask ?? 1),
  };
}

export function setWorkoutGoal(
  input: Omit<WorkoutGoalConfig, 'id' | 'effectiveFromDate'> & { effectiveDate?: string },
  db: SqlDatabasePort = getDb(),
): WorkoutGoalConfig {
  const effectiveDate = input.effectiveDate ?? toCalendarDateKey(new Date());
  const nowIso = new Date().toISOString();

  db.withTransactionSync(() => {
    const existing = db.getFirstSync<{ id: string }>(
      'SELECT id FROM workout_goals WHERE effective_from_date = ?;',
      [effectiveDate],
    );
    if (existing) {
      db.runSync(
        `UPDATE workout_goals
         SET goal_type = ?, target_value = ?, completion_criteria = ?, min_valid_minutes = ?, rest_days_mask = ?
         WHERE id = ?;`,
        [
          input.goalType,
          Math.max(1, input.targetValue),
          input.completionCriteria,
          Math.max(1, input.minValidMinutes),
          input.restDaysMask,
          existing.id,
        ],
      );
    } else {
      db.runSync(
        `INSERT INTO workout_goals
         (id, effective_from_date, goal_type, target_value, completion_criteria, min_valid_minutes, rest_days_mask, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          generateId('wgoal'),
          effectiveDate,
          input.goalType,
          Math.max(1, input.targetValue),
          input.completionCriteria,
          Math.max(1, input.minValidMinutes),
          input.restDaysMask,
          nowIso,
        ],
      );
    }
    syncDailySummaryWorkouts(effectiveDate, db);
  });

  return getActiveWorkoutGoal(effectiveDate, db);
}

export function toggleManualRestDay(
  logicalDate: string,
  db: SqlDatabasePort = getDb(),
): boolean {
  return db.withTransactionSync(() => {
    syncDailySummaryWorkouts(logicalDate, db);
    db.runSync(
      `UPDATE daily_summaries
       SET is_manual_rest_day = CASE WHEN is_manual_rest_day = 1 THEN 0 ELSE 1 END
       WHERE logical_date = ?;`,
      [logicalDate],
    );
    syncDailySummaryWorkouts(logicalDate, db);
    const updated = db.getFirstSync<{ is_manual_rest_day: number }>(
      'SELECT is_manual_rest_day FROM daily_summaries WHERE logical_date = ?;',
      [logicalDate],
    );
    return Boolean(updated?.is_manual_rest_day);
  });
}

export function getMonthCalendarSummaries(
  year: number,
  monthZeroBased: number,
  db: SqlDatabasePort = getDb(),
): Map<string, CalendarDaySummary> {
  const startKey = `${year}-${String(monthZeroBased + 1).padStart(2, '0')}-01`;
  const lastDay = new Date(year, monthZeroBased + 1, 0).getDate();
  const endKey = `${year}-${String(monthZeroBased + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

  const rows = db.getAllSync<Record<string, unknown>>(
    `SELECT * FROM daily_summaries
     WHERE logical_date >= ? AND logical_date <= ?
     ORDER BY logical_date ASC;`,
    [startKey, endKey],
  );

  const activeGoal = getActiveWorkoutGoal(endKey, db);
  const map = new Map<string, CalendarDaySummary>();

  for (let day = 1; day <= lastDay; day++) {
    const key = `${year}-${String(monthZeroBased + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const weekday = new Date(year, monthZeroBased, day, 12, 0, 0).getDay();
    const isScheduledRest = (activeGoal.restDaysMask & (1 << weekday)) !== 0;

    map.set(key, {
      logicalDate: key,
      hydrationBaseGoalMl: 2200,
      hydrationWorkoutBonusMl: 0,
      hydrationConsumedMl: 0,
      hydrationGoalMet: false,
      workoutSessionsCount: 0,
      workoutValidSessionsCount: 0,
      workoutActiveMs: 0,
      workoutDayStatus: isScheduledRest ? 'REST_DAY' : 'NONE',
      isManualRestDay: false,
    });
  }

  for (const r of rows) {
    const key = String(r.logical_date);
    map.set(key, {
      logicalDate: key,
      hydrationBaseGoalMl: Number(r.hydration_base_goal_ml ?? 2200),
      hydrationWorkoutBonusMl: Number(r.hydration_workout_bonus_ml ?? 0),
      hydrationConsumedMl: Number(r.hydration_consumed_ml ?? 0),
      hydrationGoalMet: Boolean(r.hydration_goal_met),
      workoutSessionsCount: Number(r.workout_sessions_count ?? 0),
      workoutValidSessionsCount: Number(r.workout_valid_sessions_count ?? 0),
      workoutActiveMs: Number(r.workout_active_ms ?? 0),
      workoutDayStatus:
        (r.workout_day_status as CalendarDaySummary['workoutDayStatus']) ?? 'NONE',
      isManualRestDay: Boolean(r.is_manual_rest_day),
    });
  }

  return map;
}

/**
 * Computes current & best streaks for Hydration and Workouts (`RN-022`),
 * honoring Scheduled Rest Days so recovery days preserve workout streaks without breaking them!
 */
export function computeStreaks(
  todayLogicalDate: string,
  db: SqlDatabasePort = getDb(),
): StreaksSummary {
  const rows = db.getAllSync<Record<string, unknown>>(
    `SELECT logical_date, hydration_goal_met, workout_day_status, is_manual_rest_day
     FROM daily_summaries
     WHERE logical_date <= ?
     ORDER BY logical_date ASC;`,
    [todayLogicalDate],
  );

  if (rows.length === 0) {
    return {
      hydrationCurrentStreak: 0,
      hydrationBestStreak: 0,
      workoutCurrentStreak: 0,
      workoutBestStreak: 0,
    };
  }

  const goal = getActiveWorkoutGoal(todayLogicalDate, db);
  const byDate = new Map<
    string,
    { hydMet: boolean; wrkStatus: string; manualRest: boolean }
  >();
  for (const r of rows) {
    byDate.set(String(r.logical_date), {
      hydMet: Boolean(r.hydration_goal_met),
      wrkStatus: String(r.workout_day_status ?? 'NONE'),
      manualRest: Boolean(r.is_manual_rest_day),
    });
  }

  const firstDate = String(rows[0]!.logical_date);
  let hydRun = 0;
  let hydBest = 0;
  let wrkRun = 0;
  let wrkBest = 0;

  let cursor = firstDate;
  let guard = 0;
  while (cursor <= todayLogicalDate && guard < 4000) {
    guard++;
    const entry = byDate.get(cursor);
    const weekday = fromCalendarDateKey(cursor).getDay();
    const isRest =
      Boolean(entry?.manualRest) ||
      entry?.wrkStatus === 'REST_DAY' ||
      (goal.restDaysMask & (1 << weekday)) !== 0;

    // Hydration streak
    if (entry?.hydMet) {
      hydRun += 1;
      if (hydRun > hydBest) hydBest = hydRun;
    } else if (cursor < todayLogicalDate) {
      hydRun = 0;
    }

    // Workout streak (`RN-022`: rest days freeze/preserve streak without resetting!)
    if (entry?.wrkStatus === 'MET') {
      wrkRun += 1;
      if (wrkRun > wrkBest) wrkBest = wrkRun;
    } else if (isRest || cursor === todayLogicalDate) {
      // Preserves current `wrkRun`
    } else {
      wrkRun = 0;
    }

    cursor = addDaysToDateKey(cursor, 1);
  }

  return {
    hydrationCurrentStreak: hydRun,
    hydrationBestStreak: hydBest,
    workoutCurrentStreak: wrkRun,
    workoutBestStreak: wrkBest,
  };
}

export interface CurrentWorkoutGoalProgress {
  goal: WorkoutGoalConfig;
  doneValue: number;
  targetValue: number;
  percentage: number;
  isRestDayToday: boolean;
}

export function getCurrentWorkoutGoalProgress(
  todayLogicalDate: string,
  firstDayOfWeek: 0 | 1 = 1,
  db: SqlDatabasePort = getDb(),
): CurrentWorkoutGoalProgress {
  const goal = getActiveWorkoutGoal(todayLogicalDate, db);
  const todayDate = fromCalendarDateKey(todayLogicalDate);
  const weekday = todayDate.getDay();

  const todaySummary = db.getFirstSync<{
    workout_valid_sessions_count: number;
    workout_active_ms: number;
    is_manual_rest_day: number;
  }>(
    `SELECT workout_valid_sessions_count, workout_active_ms, is_manual_rest_day
     FROM daily_summaries WHERE logical_date = ?;`,
    [todayLogicalDate],
  );

  const isRestDayToday =
    Boolean(todaySummary?.is_manual_rest_day) || (goal.restDaysMask & (1 << weekday)) !== 0;

  if (goal.goalType === 'DAILY_SESSIONS' || goal.goalType === 'DAILY_MINUTES') {
    const done =
      goal.goalType === 'DAILY_SESSIONS'
        ? Number(todaySummary?.workout_valid_sessions_count ?? 0)
        : Math.round(Number(todaySummary?.workout_active_ms ?? 0) / 60_000);
    return {
      goal,
      doneValue: done,
      targetValue: goal.targetValue,
      percentage: Math.min(100, Math.round((done / Math.max(1, goal.targetValue)) * 100)),
      isRestDayToday,
    };
  }

  // Weekly window starting on `firstDayOfWeek`
  const diffToWeekStart = (weekday - firstDayOfWeek + 7) % 7;
  const weekStartKey = addDaysToDateKey(todayLogicalDate, -diffToWeekStart);
  const weekEndKey = addDaysToDateKey(weekStartKey, 6);

  const weekRow = db.getFirstSync<{
    validCnt: number | null;
    activeMs: number | null;
  }>(
    `SELECT SUM(workout_valid_sessions_count) AS validCnt,
            SUM(workout_active_ms) AS activeMs
     FROM daily_summaries
     WHERE logical_date >= ? AND logical_date <= ?;`,
    [weekStartKey, weekEndKey],
  );

  const done =
    goal.goalType === 'WEEKLY_SESSIONS'
      ? Number(weekRow?.validCnt ?? 0)
      : Math.round(Number(weekRow?.activeMs ?? 0) / 60_000);

  return {
    goal,
    doneValue: done,
    targetValue: goal.targetValue,
    percentage: Math.min(100, Math.round((done / Math.max(1, goal.targetValue)) * 100)),
    isRestDayToday,
  };
}

/**
 * Computes real SQLite statistics, period comparisons, and Workout × Hydration Synergy (`RF-HIS-008`, `RF-HIS-009`).
 */
export function getPeriodAnalytics(
  period: '7d' | '30d' | '12m',
  todayLogicalDate: string,
  db: SqlDatabasePort = getDb(),
): PeriodAnalytics {
  const daysSpan = period === '7d' ? 7 : period === '30d' ? 30 : 365;
  const startKey = addDaysToDateKey(todayLogicalDate, -(daysSpan - 1));
  const prevEndKey = addDaysToDateKey(startKey, -1);
  const prevStartKey = addDaysToDateKey(prevEndKey, -(daysSpan - 1));

  const currentRows = db.getAllSync<Record<string, unknown>>(
    `SELECT * FROM daily_summaries
     WHERE logical_date >= ? AND logical_date <= ?
     ORDER BY logical_date ASC;`,
    [startKey, todayLogicalDate],
  );

  const prevRows = db.getAllSync<Record<string, unknown>>(
    `SELECT * FROM daily_summaries
     WHERE logical_date >= ? AND logical_date <= ?;`,
    [prevStartKey, prevEndKey],
  );

  const byDate = new Map<string, Record<string, unknown>>();
  for (const r of currentRows) {
    byDate.set(String(r.logical_date), r);
  }

  let totalWater = 0;
  let activeDaysCount = 0;
  let metHydrationDays = 0;
  let totalWorkoutMs = 0;
  let totalWorkoutSessions = 0;
  let waterWorkoutDaysSum = 0;
  let workoutDaysCnt = 0;
  let waterNonWorkoutDaysSum = 0;
  let nonWorkoutDaysCnt = 0;

  for (const r of currentRows) {
    const consumed = Number(r.hydration_consumed_ml ?? 0);
    const sessionsCnt = Number(r.workout_sessions_count ?? 0);
    const wrkMs = Number(r.workout_active_ms ?? 0);
    if (consumed > 0 || sessionsCnt > 0) {
      activeDaysCount += 1;
      totalWater += consumed;
    }
    if (r.hydration_goal_met) metHydrationDays += 1;
    totalWorkoutMs += wrkMs;
    totalWorkoutSessions += sessionsCnt;

    if (sessionsCnt > 0) {
      waterWorkoutDaysSum += consumed;
      workoutDaysCnt += 1;
    } else if (consumed > 0) {
      waterNonWorkoutDaysSum += consumed;
      nonWorkoutDaysCnt += 1;
    }
  }

  const prevWaterSum = prevRows.reduce(
    (acc, r) => acc + Number(r.hydration_consumed_ml ?? 0),
    0,
  );
  const prevActiveDays = Math.max(
    1,
    prevRows.filter(
      (r) => Number(r.hydration_consumed_ml ?? 0) > 0 || Number(r.workout_sessions_count ?? 0) > 0,
    ).length,
  );
  const prevWorkoutMs = prevRows.reduce(
    (acc, r) => acc + Number(r.workout_active_ms ?? 0),
    0,
  );

  const avgDailyWaterMl =
    activeDaysCount > 0 ? Math.round(totalWater / activeDaysCount) : 0;
  const prevAvgDailyWaterMl =
    prevRows.length > 0 ? Math.round(prevWaterSum / prevActiveDays) : 0;
  const waterDeltaPct =
    prevAvgDailyWaterMl > 0
      ? Math.round(((avgDailyWaterMl - prevAvgDailyWaterMl) / prevAvgDailyWaterMl) * 100)
      : 0;

  const series: PeriodAnalytics['series'] = [];
  if (period === '12m') {
    const todayD = fromCalendarDateKey(todayLogicalDate);
    for (let i = 11; i >= 0; i--) {
      const mDate = new Date(todayD.getFullYear(), todayD.getMonth() - i, 1);
      const ymPrefix = `${mDate.getFullYear()}-${String(mDate.getMonth() + 1).padStart(2, '0')}`;
      const monthRows = currentRows.filter((r) => String(r.logical_date).startsWith(ymPrefix));
      const mWater = monthRows.reduce((s, r) => s + Number(r.hydration_consumed_ml ?? 0), 0);
      const mDiv = Math.max(1, monthRows.filter((r) => Number(r.hydration_consumed_ml ?? 0) > 0).length);
      const mWorkMin = Math.round(
        monthRows.reduce((s, r) => s + Number(r.workout_active_ms ?? 0), 0) / 60_000,
      );
      series.push({
        label: String(mDate.getMonth() + 1).padStart(2, '0'),
        dateKey: `${ymPrefix}-01`,
        waterMl: monthRows.length > 0 ? Math.round(mWater / mDiv) : 0,
        waterGoalMl: 2200,
        workoutMinutes: mWorkMin,
      });
    }
  } else {
    for (let i = 0; i < daysSpan; i++) {
      const key = addDaysToDateKey(startKey, i);
      const r = byDate.get(key);
      const dayNum = key.slice(8, 10);
      series.push({
        label: dayNum,
        dateKey: key,
        waterMl: Number(r?.hydration_consumed_ml ?? 0),
        waterGoalMl:
          Number(r?.hydration_base_goal_ml ?? 2200) +
          Number(r?.hydration_workout_bonus_ml ?? 0),
        workoutMinutes: Math.round(Number(r?.workout_active_ms ?? 0) / 60_000),
      });
    }
  }

  return {
    period,
    avgDailyWaterMl,
    prevAvgDailyWaterMl,
    waterDeltaPct,
    totalWorkoutMinutes: Math.round(totalWorkoutMs / 60_000),
    prevTotalWorkoutMinutes: Math.round(prevWorkoutMs / 60_000),
    workoutSessionsCompleted: totalWorkoutSessions,
    hydrationCompliancePct: Math.round((metHydrationDays / daysSpan) * 100),
    avgWaterOnWorkoutDaysMl:
      workoutDaysCnt > 0 ? Math.round(waterWorkoutDaysSum / workoutDaysCnt) : 0,
    avgWaterOnNonWorkoutDaysMl:
      nonWorkoutDaysCnt > 0 ? Math.round(waterNonWorkoutDaysSum / nonWorkoutDaysCnt) : 0,
    series,
  };
}
