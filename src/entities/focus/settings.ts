import { getDb, type SqlDatabasePort } from '@/shared/db/client';
import { generateId } from '@/shared/lib/id';
import { toCalendarDateKey } from '@/shared/lib/logicalDate';

/** Global Pomodoro preferences. Durations are always global, never per task. */
export interface FocusSettings {
  workMin: number;
  shortBreakMin: number;
  longBreakMin: number;
  /** A long break replaces the short one after every N focus sessions. */
  longBreakEvery: number;
  autoStartBreaks: boolean;
  autoStartFocus: boolean;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  keepAwake: boolean;
  /** Shows the "time for water" card during breaks. */
  breakWaterPrompt: boolean;
  /** Holds water reminders back while a focus session runs. */
  muteWaterReminders: boolean;
  /** Leaving the app during focus counts as an interruption. */
  strictMode: boolean;
}

export const DEFAULT_FOCUS_SETTINGS: FocusSettings = {
  workMin: 25,
  shortBreakMin: 5,
  longBreakMin: 15,
  longBreakEvery: 4,
  autoStartBreaks: true,
  autoStartFocus: false,
  soundEnabled: true,
  vibrationEnabled: true,
  keepAwake: false,
  breakWaterPrompt: true,
  muteWaterReminders: true,
  strictMode: false,
};

export const FOCUS_LIMITS = {
  workMin: { min: 5, max: 120 },
  shortBreakMin: { min: 1, max: 30 },
  longBreakMin: { min: 5, max: 60 },
  longBreakEvery: { min: 2, max: 8 },
  dailyGoal: { min: 1, max: 16 },
} as const;

export const FOCUS_PRESETS = {
  classic: { workMin: 25, shortBreakMin: 5, longBreakMin: 15 },
  long: { workMin: 50, shortBreakMin: 10, longBreakMin: 20 },
  short: { workMin: 15, shortBreakMin: 3, longBreakMin: 10 },
} as const;
export type FocusPresetId = keyof typeof FOCUS_PRESETS;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(v)));

export function getFocusSettings(db: SqlDatabasePort = getDb()): FocusSettings {
  const r = db.getFirstSync<Record<string, number>>('SELECT * FROM focus_settings WHERE id = 1;');
  if (!r) return { ...DEFAULT_FOCUS_SETTINGS };
  return {
    workMin: Number(r.work_min),
    shortBreakMin: Number(r.short_break_min),
    longBreakMin: Number(r.long_break_min),
    longBreakEvery: Number(r.long_break_every),
    autoStartBreaks: r.auto_start_breaks === 1,
    autoStartFocus: r.auto_start_focus === 1,
    soundEnabled: r.sound_enabled === 1,
    vibrationEnabled: r.vibration_enabled === 1,
    keepAwake: r.keep_awake === 1,
    breakWaterPrompt: r.break_water_prompt === 1,
    muteWaterReminders: r.mute_water_reminders === 1,
    strictMode: r.strict_mode === 1,
  };
}

export function updateFocusSettings(
  patch: Partial<FocusSettings>,
  db: SqlDatabasePort = getDb(),
): FocusSettings {
  const cur = { ...getFocusSettings(db), ...patch };
  const next: FocusSettings = {
    ...cur,
    workMin: clamp(cur.workMin, FOCUS_LIMITS.workMin.min, FOCUS_LIMITS.workMin.max),
    shortBreakMin: clamp(cur.shortBreakMin, FOCUS_LIMITS.shortBreakMin.min, FOCUS_LIMITS.shortBreakMin.max),
    longBreakMin: clamp(cur.longBreakMin, FOCUS_LIMITS.longBreakMin.min, FOCUS_LIMITS.longBreakMin.max),
    longBreakEvery: clamp(cur.longBreakEvery, FOCUS_LIMITS.longBreakEvery.min, FOCUS_LIMITS.longBreakEvery.max),
  };
  const b = (v: boolean) => (v ? 1 : 0);
  db.runSync(
    `INSERT INTO focus_settings
     (id, work_min, short_break_min, long_break_min, long_break_every, auto_start_breaks, auto_start_focus,
      sound_enabled, vibration_enabled, keep_awake, break_water_prompt, mute_water_reminders, strict_mode, updated_at)
     VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       work_min = excluded.work_min, short_break_min = excluded.short_break_min,
       long_break_min = excluded.long_break_min, long_break_every = excluded.long_break_every,
       auto_start_breaks = excluded.auto_start_breaks, auto_start_focus = excluded.auto_start_focus,
       sound_enabled = excluded.sound_enabled, vibration_enabled = excluded.vibration_enabled,
       keep_awake = excluded.keep_awake, break_water_prompt = excluded.break_water_prompt,
       mute_water_reminders = excluded.mute_water_reminders, strict_mode = excluded.strict_mode,
       updated_at = excluded.updated_at;`,
    [
      next.workMin, next.shortBreakMin, next.longBreakMin, next.longBreakEvery,
      b(next.autoStartBreaks), b(next.autoStartFocus), b(next.soundEnabled), b(next.vibrationEnabled),
      b(next.keepAwake), b(next.breakWaterPrompt), b(next.muteWaterReminders), b(next.strictMode),
      new Date().toISOString(),
    ],
  );
  return next;
}

export const DEFAULT_FOCUS_DAILY_GOAL = 4;

/** Daily goal in focus sessions, versioned by date so past days keep the goal they had. */
export function getFocusDailyGoal(logicalDate: string, db: SqlDatabasePort = getDb()): number {
  const r = db.getFirstSync<{ daily_pomodoros: number }>(
    `SELECT daily_pomodoros FROM focus_goals WHERE effective_from_date <= ?
     ORDER BY effective_from_date DESC LIMIT 1;`,
    [logicalDate],
  );
  return r ? Number(r.daily_pomodoros) : DEFAULT_FOCUS_DAILY_GOAL;
}

/** Every goal change, oldest first, for resolving the goal of many days in one pass. */
export function getFocusGoalHistory(db: SqlDatabasePort = getDb()): { from: string; goal: number }[] {
  return db
    .getAllSync<{ effective_from_date: string; daily_pomodoros: number }>(
      'SELECT effective_from_date, daily_pomodoros FROM focus_goals ORDER BY effective_from_date ASC;',
    )
    .map((r) => ({ from: r.effective_from_date, goal: Number(r.daily_pomodoros) }));
}

export function goalForDate(history: { from: string; goal: number }[], dateKey: string): number {
  let goal = DEFAULT_FOCUS_DAILY_GOAL;
  for (const h of history) {
    if (h.from <= dateKey) goal = h.goal;
    else break;
  }
  return goal;
}

export function setFocusDailyGoal(
  dailyPomodoros: number,
  effectiveDate = toCalendarDateKey(new Date()),
  db: SqlDatabasePort = getDb(),
): void {
  const value = clamp(dailyPomodoros, FOCUS_LIMITS.dailyGoal.min, FOCUS_LIMITS.dailyGoal.max);
  db.runSync(
    `INSERT INTO focus_goals (id, effective_from_date, daily_pomodoros, created_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(effective_from_date) DO UPDATE SET daily_pomodoros = excluded.daily_pomodoros;`,
    [generateId('fgoal'), effectiveDate, value, new Date().toISOString()],
  );
}
