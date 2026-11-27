import { ensureAndSyncDailySummaryHydration } from '@/entities/hydration-log';
import type { QuickTimerMode, WorkoutCategory } from '@/entities/workout';
import { getDb, type SqlDatabasePort } from '@/shared/db/client';
import { generateId } from '@/shared/lib/id';

export type WorkoutSessionStatus = 'COMPLETED' | 'PARTIAL' | 'ABORTED';
export type WorkoutCompletionCriteria = 'STRICT_100' | 'PCT_80' | 'MIN_MINUTES';

export interface WorkoutSessionRecord {
  id: string;
  workoutId: string | null;
  isQuickTimer: boolean;
  quickTimerMode: QuickTimerMode | null;
  workoutNameSnapshot: string;
  categorySnapshot: WorkoutCategory;
  structureSnapshotJson: string;
  logicalDate: string;
  startedAt: string;
  endedAt: string;
  timezoneOffsetMin: number;
  plannedDurationMs: number;
  effectiveActiveMs: number;
  totalPausedMs: number;
  completedBlocks: number;
  totalBlocks: number;
  completedSets: number;
  totalSets: number;
  status: WorkoutSessionStatus;
  countedForGoal: boolean;
}

/**
 * Evaluates whether a session satisfies the user's configured valid workout criteria (`RN-023`).
 */
export function doesSessionCountForGoal(
  session: {
    status: WorkoutSessionStatus;
    effectiveActiveMs: number;
    plannedDurationMs: number;
  },
  criteria: WorkoutCompletionCriteria,
  minValidMinutes = 15,
): boolean {
  if (session.status === 'ABORTED' || session.effectiveActiveMs < 30_000) return false;
  if (criteria === 'STRICT_100') {
    return session.status === 'COMPLETED';
  }
  if (criteria === 'MIN_MINUTES') {
    return session.effectiveActiveMs >= minValidMinutes * 60_000;
  }
  // PCT_80 (Default recommended)
  if (session.status === 'COMPLETED') return true;
  if (session.plannedDurationMs <= 0) {
    return session.effectiveActiveMs >= minValidMinutes * 60_000;
  }
  return session.effectiveActiveMs / session.plannedDurationMs >= 0.8;
}

export function syncDailySummaryWorkouts(
  logicalDate: string,
  db: SqlDatabasePort = getDb(),
): void {
  ensureAndSyncDailySummaryHydration(logicalDate, db);

  const goalRow = db.getFirstSync<{
    goal_type: string;
    target_value: number;
    completion_criteria: WorkoutCompletionCriteria;
    min_valid_minutes: number;
    rest_days_mask: number;
  }>(
    `SELECT goal_type, target_value, completion_criteria, min_valid_minutes, rest_days_mask
     FROM workout_goals
     WHERE effective_from_date <= ?
     ORDER BY effective_from_date DESC
     LIMIT 1;`,
    [logicalDate],
  );

  const sessions = db.getAllSync<{
    status: WorkoutSessionStatus;
    effective_active_ms: number;
    counted_for_goal: number;
  }>(
    `SELECT status, effective_active_ms, counted_for_goal
     FROM workout_sessions
     WHERE logical_date = ? AND status != 'ABORTED';`,
    [logicalDate],
  );

  const summaryRow = db.getFirstSync<{ is_manual_rest_day: number }>(
    'SELECT is_manual_rest_day FROM daily_summaries WHERE logical_date = ?;',
    [logicalDate],
  );

  const sessionsCount = sessions.length;
  const validCount = sessions.filter((s) => Boolean(s.counted_for_goal)).length;
  const activeMs = sessions.reduce((acc, s) => acc + Number(s.effective_active_ms ?? 0), 0);

  const [y, m, d] = logicalDate.split('-').map(Number);
  const weekday = new Date(y ?? 2026, (m ?? 1) - 1, d ?? 1, 12, 0, 0).getDay(); // 0=Sun..6=Sat
  const restMask = goalRow?.rest_days_mask ?? 0;
  const isScheduledRest =
    Boolean(summaryRow?.is_manual_rest_day) || ((restMask & (1 << weekday)) !== 0);

  let dayStatus: 'NONE' | 'PARTIAL' | 'MET' | 'REST_DAY' = 'NONE';
  const goalType = goalRow?.goal_type ?? 'WEEKLY_SESSIONS';
  const targetVal = goalRow?.target_value ?? 4;

  if (goalType === 'DAILY_MINUTES') {
    if (activeMs >= targetVal * 60_000) dayStatus = 'MET';
    else if (activeMs > 0) dayStatus = 'PARTIAL';
    else if (isScheduledRest) dayStatus = 'REST_DAY';
  } else if (goalType === 'DAILY_SESSIONS') {
    if (validCount >= targetVal) dayStatus = 'MET';
    else if (sessionsCount > 0) dayStatus = 'PARTIAL';
    else if (isScheduledRest) dayStatus = 'REST_DAY';
  } else {
    // Weekly goal: any day with >= 1 valid session is visually marked MET on the day ring
    if (validCount >= 1) dayStatus = 'MET';
    else if (sessionsCount > 0) dayStatus = 'PARTIAL';
    else if (isScheduledRest) dayStatus = 'REST_DAY';
  }

  db.runSync(
    `UPDATE daily_summaries
     SET workout_sessions_count = ?,
         workout_valid_sessions_count = ?,
         workout_active_ms = ?,
         workout_goal_snapshot_json = ?,
         workout_day_status = ?,
         updated_at = ?
     WHERE logical_date = ?;`,
    [
      sessionsCount,
      validCount,
      activeMs,
      JSON.stringify({
        goalType,
        targetValue: targetVal,
      }),
      dayStatus,
      new Date().toISOString(),
      logicalDate,
    ],
  );
}

export function recordWorkoutSession(
  input: Omit<WorkoutSessionRecord, 'id' | 'countedForGoal'> & { id?: string },
  db: SqlDatabasePort = getDb(),
): WorkoutSessionRecord {
  const id = input.id ?? generateId('wsess');

  return db.withTransactionSync(() => {
    const goalRow = db.getFirstSync<{
      completion_criteria: WorkoutCompletionCriteria;
      min_valid_minutes: number;
    }>(
      `SELECT completion_criteria, min_valid_minutes
       FROM workout_goals
       WHERE effective_from_date <= ?
       ORDER BY effective_from_date DESC
       LIMIT 1;`,
      [input.logicalDate],
    );

    const counted = doesSessionCountForGoal(
      {
        status: input.status,
        effectiveActiveMs: input.effectiveActiveMs,
        plannedDurationMs: input.plannedDurationMs,
      },
      goalRow?.completion_criteria ?? 'PCT_80',
      goalRow?.min_valid_minutes ?? 15,
    );

    db.runSync(
      `INSERT INTO workout_sessions
       (id, workout_id, is_quick_timer, quick_timer_mode, workout_name_snapshot,
        category_snapshot, structure_snapshot_json, logical_date, started_at, ended_at,
        timezone_offset_min, planned_duration_ms, effective_active_ms, total_paused_ms,
        completed_blocks, total_blocks, completed_sets, total_sets, status, counted_for_goal)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        id,
        input.workoutId,
        input.isQuickTimer ? 1 : 0,
        input.quickTimerMode,
        input.workoutNameSnapshot,
        input.categorySnapshot,
        input.structureSnapshotJson,
        input.logicalDate,
        input.startedAt,
        input.endedAt,
        input.timezoneOffsetMin,
        input.plannedDurationMs,
        input.effectiveActiveMs,
        input.totalPausedMs,
        input.completedBlocks,
        input.totalBlocks,
        input.completedSets,
        input.totalSets,
        input.status,
        counted ? 1 : 0,
      ],
    );

    syncDailySummaryWorkouts(input.logicalDate, db);

    return {
      ...input,
      id,
      countedForGoal: counted,
    };
  });
}

export function getSessionById(
  sessionId: string,
  db: SqlDatabasePort = getDb(),
): WorkoutSessionRecord | null {
  const r = db.getFirstSync<Record<string, unknown>>(
    'SELECT * FROM workout_sessions WHERE id = ?;',
    [sessionId],
  );
  if (!r) return null;
  return mapSessionRow(r);
}

export function getSessionsForDate(
  logicalDate: string,
  db: SqlDatabasePort = getDb(),
): WorkoutSessionRecord[] {
  return db
    .getAllSync<Record<string, unknown>>(
      'SELECT * FROM workout_sessions WHERE logical_date = ? ORDER BY started_at DESC;',
      [logicalDate],
    )
    .map(mapSessionRow);
}

export function getSessionsForWorkout(
  workoutId: string,
  db: SqlDatabasePort = getDb(),
): WorkoutSessionRecord[] {
  return db
    .getAllSync<Record<string, unknown>>(
      'SELECT * FROM workout_sessions WHERE workout_id = ? ORDER BY started_at DESC LIMIT 50;',
      [workoutId],
    )
    .map(mapSessionRow);
}

export function deleteWorkoutSession(
  sessionId: string,
  db: SqlDatabasePort = getDb(),
): string | null {
  return db.withTransactionSync(() => {
    const existing = db.getFirstSync<{ logical_date: string }>(
      'SELECT logical_date FROM workout_sessions WHERE id = ?;',
      [sessionId],
    );
    if (!existing) return null;

    db.runSync('DELETE FROM workout_sessions WHERE id = ?;', [sessionId]);
    syncDailySummaryWorkouts(existing.logical_date, db);
    return existing.logical_date;
  });
}

function mapSessionRow(r: Record<string, unknown>): WorkoutSessionRecord {
  return {
    id: String(r.id),
    workoutId: (r.workout_id as string | null) ?? null,
    isQuickTimer: Boolean(r.is_quick_timer),
    quickTimerMode: (r.quick_timer_mode as QuickTimerMode | null) ?? null,
    workoutNameSnapshot: String(r.workout_name_snapshot),
    categorySnapshot: (r.category_snapshot as WorkoutCategory) ?? 'HIIT',
    structureSnapshotJson: String(r.structure_snapshot_json ?? '[]'),
    logicalDate: String(r.logical_date),
    startedAt: String(r.started_at),
    endedAt: String(r.ended_at),
    timezoneOffsetMin: Number(r.timezone_offset_min ?? 0),
    plannedDurationMs: Number(r.planned_duration_ms ?? 0),
    effectiveActiveMs: Number(r.effective_active_ms ?? 0),
    totalPausedMs: Number(r.total_paused_ms ?? 0),
    completedBlocks: Number(r.completed_blocks ?? 0),
    totalBlocks: Number(r.total_blocks ?? 1),
    completedSets: Number(r.completed_sets ?? 0),
    totalSets: Number(r.total_sets ?? 1),
    status: (r.status as WorkoutSessionStatus) ?? 'COMPLETED',
    countedForGoal: Boolean(r.counted_for_goal),
  };
}
