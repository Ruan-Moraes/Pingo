import { getDb, type SqlDatabasePort } from '@/shared/db/client';
import { addDaysToDateKey, fromCalendarDateKey } from '@/shared/lib/logicalDate';
import { getFocusGoalHistory, goalForDate } from './settings';

export type FocusPeriod = '7d' | '30d' | '12m';

export interface FocusSeriesPoint {
  label: string;
  dateKey: string;
  focusMin: number;
  completed: number;
  abandoned: number;
  /** Daily goal in sessions (for 12m: average sessions per day in the month vs. the goal). */
  goal: number;
  goalMet: boolean;
}

export interface FocusHourBucket {
  hour: number;
  focusMin: number;
  completed: number;
  abandoned: number;
}

export interface FocusTaskShare {
  taskId: string | null;
  title: string | null;
  colorHex: string | null;
  focusMin: number;
  completed: number;
  estimated: number | null;
  totalCompleted: number | null;
}

export interface FocusPeriodAnalytics {
  period: FocusPeriod;
  totalFocusMin: number;
  /** Average over the days of the period that had any focus. */
  avgDailyFocusMin: number;
  prevAvgDailyFocusMin: number;
  /** Change of the daily average against the previous period of the same length, in %. */
  deltaPct: number;
  completed: number;
  abandoned: number;
  interruptions: number;
  /** completed / (completed + abandoned), 0..100. */
  completionRatePct: number;
  goalDaysMet: number;
  activeDays: number;
  series: FocusSeriesPoint[];
  byHour: FocusHourBucket[];
  /** Hour range where most sessions get abandoned (null when there is not enough data). */
  worstHour: number | null;
  /** Hour with the most completed focus minutes. */
  bestHour: number | null;
  byTask: FocusTaskShare[];
  /** Best weekday (0 = Sunday) by average focus minutes. */
  bestWeekday: number | null;
}

interface Row {
  logical_date: string;
  started_at: string;
  timezone_offset_min: number;
  actual_ms: number;
  status: string;
  interruptions: number;
  task_id: string | null;
  task_title_snapshot: string | null;
}

/** Local hour a session started in, using the offset stored with it (stays right across DST changes). */
export function localHourOf(startedAtIso: string, offsetMin: number): number {
  const d = new Date(startedAtIso);
  const minutes = d.getUTCHours() * 60 + d.getUTCMinutes() + offsetMin;
  return Math.floor((((minutes % 1440) + 1440) % 1440) / 60);
}

function readRows(fromKey: string, toKey: string, db: SqlDatabasePort): Row[] {
  return db.getAllSync<Row>(
    `SELECT logical_date, started_at, timezone_offset_min, actual_ms, status, interruptions, task_id, task_title_snapshot
     FROM focus_sessions WHERE kind = 'FOCUS' AND logical_date >= ? AND logical_date <= ?
     ORDER BY logical_date ASC;`,
    [fromKey, toKey],
  );
}

/** Sessions counted as focus time: completed and abandoned ones both add the minutes they ran. */
const minutesOf = (ms: number) => ms / 60_000;

export function getFocusPeriodAnalytics(
  period: FocusPeriod,
  todayLogicalDate: string,
  db: SqlDatabasePort = getDb(),
): FocusPeriodAnalytics {
  const span = period === '7d' ? 7 : period === '30d' ? 30 : 365;
  const startKey = addDaysToDateKey(todayLogicalDate, -(span - 1));
  const prevEnd = addDaysToDateKey(startKey, -1);
  const prevStart = addDaysToDateKey(prevEnd, -(span - 1));
  const rows = readRows(startKey, todayLogicalDate, db);
  const prevRows = readRows(prevStart, prevEnd, db);
  const goals = getFocusGoalHistory(db);

  const byDay = new Map<string, { ms: number; c: number; a: number }>();
  const byHour: FocusHourBucket[] = Array.from({ length: 24 }, (_, hour) => ({ hour, focusMin: 0, completed: 0, abandoned: 0 }));
  const byTaskMap = new Map<string, FocusTaskShare>();
  let completed = 0;
  let abandoned = 0;
  let interruptions = 0;
  let totalMs = 0;

  for (const r of rows) {
    const d = byDay.get(r.logical_date) ?? { ms: 0, c: 0, a: 0 };
    d.ms += r.actual_ms;
    if (r.status === 'COMPLETED') d.c += 1;
    if (r.status === 'ABANDONED') d.a += 1;
    byDay.set(r.logical_date, d);

    const h = byHour[localHourOf(r.started_at, r.timezone_offset_min)]!;
    h.focusMin += minutesOf(r.actual_ms);
    if (r.status === 'COMPLETED') h.completed += 1;
    if (r.status === 'ABANDONED') h.abandoned += 1;

    const key = r.task_id ?? `__title:${r.task_title_snapshot ?? ''}`;
    const t = byTaskMap.get(key) ?? {
      taskId: r.task_id,
      title: r.task_title_snapshot,
      colorHex: null,
      focusMin: 0,
      completed: 0,
      estimated: null,
      totalCompleted: null,
    };
    t.focusMin += minutesOf(r.actual_ms);
    if (r.status === 'COMPLETED') t.completed += 1;
    byTaskMap.set(key, t);

    totalMs += r.actual_ms;
    interruptions += r.interruptions;
    if (r.status === 'COMPLETED') completed += 1;
    if (r.status === 'ABANDONED') abandoned += 1;
  }

  // Current task details (color, estimate) for the shares that still have a task.
  const taskIds = [...byTaskMap.values()].map((t) => t.taskId).filter((x): x is string => !!x);
  if (taskIds.length > 0) {
    const placeholders = taskIds.map(() => '?').join(',');
    const tasks = db.getAllSync<{ id: string; title: string; color_hex: string; estimated_pomodoros: number; completed_pomodoros: number }>(
      `SELECT id, title, color_hex, estimated_pomodoros, completed_pomodoros FROM focus_tasks WHERE id IN (${placeholders});`,
      taskIds,
    );
    for (const t of tasks) {
      const share = byTaskMap.get(t.id);
      if (!share) continue;
      share.title = t.title;
      share.colorHex = t.color_hex;
      share.estimated = Number(t.estimated_pomodoros);
      share.totalCompleted = Number(t.completed_pomodoros);
    }
  }

  const series: FocusSeriesPoint[] = [];
  let goalDaysMet = 0;
  const weekdayAgg = Array.from({ length: 7 }, () => ({ ms: 0, days: 0 }));
  for (let i = 0; i < span; i++) {
    const key = addDaysToDateKey(startKey, i);
    const d = byDay.get(key);
    const goal = goalForDate(goals, key);
    const met = (d?.c ?? 0) >= goal;
    if (d && met) goalDaysMet += 1;
    if (d) {
      const wd = fromCalendarDateKey(key).getDay();
      weekdayAgg[wd]!.ms += d.ms;
      weekdayAgg[wd]!.days += 1;
    }
    if (period !== '12m') {
      series.push({
        label: key.slice(8, 10),
        dateKey: key,
        focusMin: Math.round(minutesOf(d?.ms ?? 0)),
        completed: d?.c ?? 0,
        abandoned: d?.a ?? 0,
        goal,
        goalMet: !!d && met,
      });
    }
  }
  if (period === '12m') {
    const today = fromCalendarDateKey(todayLogicalDate);
    for (let i = 11; i >= 0; i--) {
      const m = new Date(today.getFullYear(), today.getMonth() - i, 1);
      const prefix = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`;
      let ms = 0;
      let c = 0;
      let a = 0;
      let days = 0;
      for (const [k, d] of byDay) {
        if (!k.startsWith(prefix)) continue;
        ms += d.ms;
        c += d.c;
        a += d.a;
        days += 1;
      }
      const goal = goalForDate(goals, `${prefix}-28`);
      const avgPerDay = days > 0 ? c / days : 0;
      series.push({
        label: String(m.getMonth() + 1).padStart(2, '0'),
        dateKey: `${prefix}-01`,
        // Average focus minutes per active day, so months compare fairly.
        focusMin: days > 0 ? Math.round(minutesOf(ms) / days) : 0,
        completed: c,
        abandoned: a,
        goal,
        goalMet: days > 0 && avgPerDay >= goal,
      });
    }
  }

  const activeDays = byDay.size;
  const avgDailyFocusMin = activeDays > 0 ? Math.round(minutesOf(totalMs) / activeDays) : 0;
  const prevDays = new Set(prevRows.map((r) => r.logical_date)).size;
  const prevMs = prevRows.reduce((s, r) => s + r.actual_ms, 0);
  const prevAvgDailyFocusMin = prevDays > 0 ? Math.round(minutesOf(prevMs) / prevDays) : 0;
  const deltaPct = prevAvgDailyFocusMin > 0
    ? Math.round(((avgDailyFocusMin - prevAvgDailyFocusMin) / prevAvgDailyFocusMin) * 100)
    : 0;

  // "Where it went wrong": needs at least 2 abandoned sessions in that hour to call it out.
  let worstHour: number | null = null;
  let worstRate = 0;
  for (const h of byHour) {
    const total = h.completed + h.abandoned;
    if (h.abandoned < 2 || total === 0) continue;
    const rate = h.abandoned / total;
    if (rate > worstRate) {
      worstRate = rate;
      worstHour = h.hour;
    }
  }
  let bestHour: number | null = null;
  let bestMin = 0;
  for (const h of byHour) {
    if (h.focusMin > bestMin) {
      bestMin = h.focusMin;
      bestHour = h.hour;
    }
  }
  let bestWeekday: number | null = null;
  let bestWdAvg = 0;
  weekdayAgg.forEach((w, i) => {
    const avg = w.days > 0 ? w.ms / w.days : 0;
    if (avg > bestWdAvg) {
      bestWdAvg = avg;
      bestWeekday = i;
    }
  });

  const decided = completed + abandoned;
  return {
    period,
    totalFocusMin: Math.round(minutesOf(totalMs)),
    avgDailyFocusMin,
    prevAvgDailyFocusMin,
    deltaPct,
    completed,
    abandoned,
    interruptions,
    completionRatePct: decided > 0 ? Math.round((completed / decided) * 100) : 0,
    goalDaysMet,
    activeDays,
    series,
    byHour: byHour.map((h) => ({ ...h, focusMin: Math.round(h.focusMin) })),
    worstHour,
    bestHour,
    byTask: [...byTaskMap.values()]
      .map((t) => ({ ...t, focusMin: Math.round(t.focusMin) }))
      .sort((a, b) => b.focusMin - a.focusMin),
    bestWeekday,
  };
}

export interface FocusStreak {
  current: number;
  best: number;
}

/** Consecutive days with the daily focus goal met. Today only extends the run, never breaks it. */
export function computeFocusStreak(todayLogicalDate: string, db: SqlDatabasePort = getDb()): FocusStreak {
  const rows = db.getAllSync<{ logical_date: string; c: number }>(
    `SELECT logical_date, SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END) AS c
     FROM focus_sessions WHERE kind = 'FOCUS' AND logical_date <= ?
     GROUP BY logical_date ORDER BY logical_date ASC;`,
    [todayLogicalDate],
  );
  if (rows.length === 0) return { current: 0, best: 0 };
  const goals = getFocusGoalHistory(db);
  const done = new Map(rows.map((r) => [r.logical_date, Number(r.c)]));
  let run = 0;
  let best = 0;
  let cursor = rows[0]!.logical_date;
  let guard = 0;
  while (cursor <= todayLogicalDate && guard < 4000) {
    guard++;
    if ((done.get(cursor) ?? 0) >= goalForDate(goals, cursor)) {
      run += 1;
      best = Math.max(best, run);
    } else if (cursor < todayLogicalDate) {
      run = 0;
    }
    cursor = addDaysToDateKey(cursor, 1);
  }
  return { current: run, best };
}

export interface FocusCalendarDay {
  completed: number;
  focusMs: number;
  goal: number;
}

/** Per-day focus totals for a month (only days with focus are present). */
export function getFocusMonthDays(
  year: number,
  monthZeroBased: number,
  db: SqlDatabasePort = getDb(),
): Map<string, FocusCalendarDay> {
  const prefix = `${year}-${String(monthZeroBased + 1).padStart(2, '0')}`;
  const rows = db.getAllSync<{ logical_date: string; c: number; ms: number }>(
    `SELECT logical_date, SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END) AS c, SUM(actual_ms) AS ms
     FROM focus_sessions WHERE kind = 'FOCUS' AND logical_date >= ? AND logical_date <= ?
     GROUP BY logical_date;`,
    [`${prefix}-01`, `${prefix}-31`],
  );
  const goals = getFocusGoalHistory(db);
  const map = new Map<string, FocusCalendarDay>();
  for (const r of rows) {
    map.set(r.logical_date, { completed: Number(r.c), focusMs: Number(r.ms), goal: goalForDate(goals, r.logical_date) });
  }
  return map;
}

export interface FocusLifetime {
  totalFocusMs: number;
  completed: number;
  firstDate: string | null;
}

export function getFocusLifetime(db: SqlDatabasePort = getDb()): FocusLifetime {
  const r = db.getFirstSync<{ ms: number | null; c: number | null; first: string | null }>(
    `SELECT SUM(actual_ms) AS ms, SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END) AS c, MIN(logical_date) AS first
     FROM focus_sessions WHERE kind = 'FOCUS';`,
  );
  return { totalFocusMs: Number(r?.ms ?? 0), completed: Number(r?.c ?? 0), firstDate: r?.first ?? null };
}

/** Focus minutes per day joined with water, for the focus × water comparison in Trends. */
export function getFocusWaterSynergy(
  period: FocusPeriod,
  todayLogicalDate: string,
  db: SqlDatabasePort = getDb(),
): { avgFocusOnGoalMetDaysMin: number; avgFocusOnOtherDaysMin: number; sampleDays: number } {
  const span = period === '7d' ? 7 : period === '30d' ? 30 : 365;
  const startKey = addDaysToDateKey(todayLogicalDate, -(span - 1));
  const rows = db.getAllSync<{ ms: number; met: number }>(
    `SELECT SUM(f.actual_ms) AS ms, COALESCE(d.hydration_goal_met, 0) AS met
     FROM focus_sessions f LEFT JOIN daily_summaries d ON d.logical_date = f.logical_date
     WHERE f.kind = 'FOCUS' AND f.logical_date >= ? AND f.logical_date <= ?
     GROUP BY f.logical_date;`,
    [startKey, todayLogicalDate],
  );
  const met = rows.filter((r) => Number(r.met) === 1);
  const other = rows.filter((r) => Number(r.met) !== 1);
  const avg = (xs: { ms: number }[]) => (xs.length ? Math.round(xs.reduce((s, r) => s + Number(r.ms), 0) / xs.length / 60_000) : 0);
  return { avgFocusOnGoalMetDaysMin: avg(met), avgFocusOnOtherDaysMin: avg(other), sampleDays: rows.length };
}
