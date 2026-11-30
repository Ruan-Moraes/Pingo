import { getDb, type SqlDatabasePort } from '@/shared/db/client';
import { MAX_NOTIFICATION_CONTAINERS } from '@/shared/db/schema';
import { generateId } from '@/shared/lib/id';
import { toCalendarDateKey } from '@/shared/lib/logicalDate';
import {
  VALIDATION_LIMITS,
  volumeToCanonicalMl,
  type VolumeUnit,
} from '@/shared/lib/units';

export type BeverageType = 'WATER' | 'TEA' | 'ISOTONIC' | 'COFFEE' | 'JUICE';
export type HydrationLogSource =
  | 'APP_QUICK'
  | 'APP_CUSTOM'
  | 'RETROACTIVE'
  | 'NOTIFICATION_ACTION'
  | 'IN_WORKOUT';

export const BEVERAGE_HYDRATION_FACTORS: Record<BeverageType, number> = {
  WATER: 1.0,
  TEA: 1.0,
  ISOTONIC: 1.0,
  COFFEE: 0.9,
  JUICE: 0.95,
};

export interface HydrationContainer {
  id: string;
  name: string;
  iconKey: string;
  colorHex: string;
  capacityMl: number;
  originalValue: number;
  originalUnit: VolumeUnit;
  defaultBeverageType: BeverageType;
  hydrationFactor: number;
  isWorkoutDefault: boolean;
  sortOrder: number;
  /** Offered as a quick-log button on water reminders (at most `MAX_NOTIFICATION_CONTAINERS`). */
  showInNotifications: boolean;
}

export { MAX_NOTIFICATION_CONTAINERS };

/** The cups a reminder offers as buttons, in the quick-log order. */
export function pickNotificationContainers<T extends Pick<HydrationContainer, 'showInNotifications'>>(containers: T[]): T[] {
  return containers.filter((c) => c.showInNotifications).slice(0, MAX_NOTIFICATION_CONTAINERS);
}

/** Whether `id` may be switched on as a notification cup without going over the limit. */
export function canShowInNotifications(
  containers: Pick<HydrationContainer, 'id' | 'showInNotifications'>[],
  id: string | undefined,
): boolean {
  return containers.filter((c) => c.showInNotifications && c.id !== id).length < MAX_NOTIFICATION_CONTAINERS;
}

export interface HydrationLog {
  id: string;
  logicalDate: string;
  loggedAt: string;
  timezoneOffsetMin: number;
  containerId: string | null;
  containerNameSnapshot: string | null;
  workoutSessionId: string | null;
  beverageType: BeverageType;
  volumeMl: number;
  hydrationFactor: number;
  effectiveMl: number;
  originalValue: number;
  originalUnit: VolumeUnit;
  source: HydrationLogSource;
}

export interface DailyHydrationProgress {
  logicalDate: string;
  baseGoalMl: number;
  workoutBonusMl: number;
  totalGoalMl: number;
  consumedEffectiveMl: number;
  remainingMl: number;
  excessMl: number;
  percentage: number;
  goalMet: boolean;
  logs: HydrationLog[];
}

export function getActiveContainers(db: SqlDatabasePort = getDb()): HydrationContainer[] {
  const rows = db.getAllSync<Record<string, unknown>>(
    `SELECT * FROM hydration_containers
     WHERE archived_at IS NULL
     ORDER BY sort_order ASC;`,
  );
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    iconKey: String(r.icon_key ?? 'cup'),
    colorHex: String(r.color_hex ?? '#0284C7'),
    capacityMl: Number(r.capacity_ml),
    originalValue: Number(r.original_value),
    originalUnit: (r.original_unit as VolumeUnit) ?? 'ml',
    defaultBeverageType: (r.default_beverage_type as BeverageType) ?? 'WATER',
    hydrationFactor: Number(r.hydration_factor ?? 1.0),
    isWorkoutDefault: Boolean(r.is_workout_default),
    sortOrder: Number(r.sort_order ?? 0),
    showInNotifications: Boolean(r.show_in_notifications),
  }));
}

export function upsertContainer(
  input: {
    id?: string;
    name: string;
    iconKey: string;
    colorHex: string;
    value: number;
    unit: VolumeUnit;
    isWorkoutDefault?: boolean;
    /** Left unchanged when omitted; switching on past the limit is ignored. */
    showInNotifications?: boolean;
  },
  db: SqlDatabasePort = getDb(),
): HydrationContainer {
  const capacityMl = Math.max(
    VALIDATION_LIMITS.MIN_CONTAINER_ML,
    Math.min(VALIDATION_LIMITS.MAX_CONTAINER_ML, volumeToCanonicalMl(input.value, input.unit)),
  );
  const cleanName = input.name.trim() || `${capacityMl} ml`;

  return db.withTransactionSync(() => {
    if (input.isWorkoutDefault) {
      db.runSync('UPDATE hydration_containers SET is_workout_default = 0;');
    }
    const showInNotifications =
      input.showInNotifications === undefined
        ? undefined
        : input.showInNotifications && canShowInNotifications(getActiveContainers(db), input.id);

    if (input.id) {
      db.runSync(
        `UPDATE hydration_containers
         SET name = ?, icon_key = ?, color_hex = ?, capacity_ml = ?, original_value = ?, original_unit = ?, is_workout_default = ?
         WHERE id = ?;`,
        [
          cleanName,
          input.iconKey,
          input.colorHex,
          capacityMl,
          input.value,
          input.unit,
          input.isWorkoutDefault ? 1 : 0,
          input.id,
        ],
      );
      if (showInNotifications !== undefined) {
        db.runSync('UPDATE hydration_containers SET show_in_notifications = ? WHERE id = ?;', [
          showInNotifications ? 1 : 0,
          input.id,
        ]);
      }
      const updated = getActiveContainers(db).find((c) => c.id === input.id);
      if (updated) return updated;
    }

    const maxOrderRow = db.getFirstSync<{ maxOrder: number | null }>(
      'SELECT MAX(sort_order) AS maxOrder FROM hydration_containers WHERE archived_at IS NULL;',
    );
    const nextOrder = (maxOrderRow?.maxOrder ?? -1) + 1;
    const id = generateId('cnt');

    db.runSync(
      `INSERT INTO hydration_containers
       (id, name, icon_key, color_hex, capacity_ml, original_value, original_unit, is_workout_default, sort_order, show_in_notifications)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        id,
        cleanName,
        input.iconKey,
        input.colorHex,
        capacityMl,
        input.value,
        input.unit,
        input.isWorkoutDefault ? 1 : 0,
        nextOrder,
        showInNotifications ? 1 : 0,
      ],
    );

    return getActiveContainers(db).find((c) => c.id === id)!;
  });
}

export function reorderContainers(
  orderedIds: string[],
  db: SqlDatabasePort = getDb(),
): void {
  db.withTransactionSync(() => {
    orderedIds.forEach((id, index) => {
      db.runSync('UPDATE hydration_containers SET sort_order = ? WHERE id = ?;', [index, id]);
    });
  });
}

export function archiveContainer(id: string, db: SqlDatabasePort = getDb()): void {
  const active = getActiveContainers(db);
  if (active.length <= 1) return; // Always keep at least 1 container available
  db.runSync('UPDATE hydration_containers SET archived_at = ? WHERE id = ?;', [
    new Date().toISOString(),
    id,
  ]);
}

/**
 * Resolves the basal hydration goal in effect on `logicalDate` (`RN-020` historical immutability).
 */
export function getEffectiveHydrationBaseGoalMl(
  logicalDate: string,
  db: SqlDatabasePort = getDb(),
): number {
  const existingSummary = db.getFirstSync<{ hydration_base_goal_ml: number }>(
    'SELECT hydration_base_goal_ml FROM daily_summaries WHERE logical_date = ?;',
    [logicalDate],
  );
  if (existingSummary && existingSummary.hydration_base_goal_ml > 0) {
    return existingSummary.hydration_base_goal_ml;
  }

  const goalRow = db.getFirstSync<{ base_goal_ml: number }>(
    `SELECT base_goal_ml FROM hydration_goals
     WHERE effective_from_date <= ?
     ORDER BY effective_from_date DESC
     LIMIT 1;`,
    [logicalDate],
  );
  return goalRow?.base_goal_ml ?? 2_200;
}

/** Links water logged during a workout to its session once the session row exists. */
export function linkHydrationLogsToSession(logIds: string[], sessionId: string, db: SqlDatabasePort = getDb()): void {
  if (!logIds.length) return;
  const marks = logIds.map(() => '?').join(', ');
  db.runSync(`UPDATE hydration_logs SET workout_session_id = ? WHERE id IN (${marks});`, [sessionId, ...logIds]);
}

/** Current basal goal and whether it was calculated from the profile or set manually. */
export function getActiveHydrationGoalConfig(
  logicalDate: string,
  db: SqlDatabasePort = getDb(),
): { baseGoalMl: number; mode: 'CALCULATED' | 'MANUAL' } {
  const row = db.getFirstSync<{ base_goal_ml: number; goal_mode: string }>(
    `SELECT base_goal_ml, goal_mode FROM hydration_goals
     WHERE effective_from_date <= ?
     ORDER BY effective_from_date DESC
     LIMIT 1;`,
    [logicalDate],
  );
  return { baseGoalMl: row?.base_goal_ml ?? 2_200, mode: row?.goal_mode === 'MANUAL' ? 'MANUAL' : 'CALCULATED' };
}

/**
 * Sets a new basal hydration goal effective from `effectiveFromDate` (usually today Logical Date),
 * preserving all historical days strictly prior to `effectiveFromDate` (`RN-020`, `CC-010`).
 */
export function setDailyHydrationGoal(
  input: {
    value: number;
    unit: VolumeUnit;
    mode: 'CALCULATED' | 'MANUAL';
    effectiveDate?: string;
  },
  db: SqlDatabasePort = getDb(),
): number {
  const effectiveDate = input.effectiveDate ?? toCalendarDateKey(new Date());
  const goalMl = Math.max(
    VALIDATION_LIMITS.MIN_DAILY_GOAL_ML,
    Math.min(VALIDATION_LIMITS.MAX_DAILY_GOAL_ML, volumeToCanonicalMl(input.value, input.unit)),
  );
  const nowIso = new Date().toISOString();

  db.withTransactionSync(() => {
    const existingToday = db.getFirstSync<{ id: string }>(
      'SELECT id FROM hydration_goals WHERE effective_from_date = ?;',
      [effectiveDate],
    );

    if (existingToday) {
      db.runSync(
        `UPDATE hydration_goals
         SET base_goal_ml = ?, goal_mode = ?, original_value = ?, original_unit = ?
         WHERE id = ?;`,
        [goalMl, input.mode, input.value, input.unit, existingToday.id],
      );
    } else {
      db.runSync(
        `INSERT INTO hydration_goals
         (id, effective_from_date, base_goal_ml, goal_mode, original_value, original_unit, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?);`,
        [generateId('hgoal'), effectiveDate, goalMl, input.mode, input.value, input.unit, nowIso],
      );
    }

    ensureAndSyncDailySummaryHydration(effectiveDate, db, goalMl);
  });

  return goalMl;
}

export function addWorkoutHydrationBonusForDate(
  logicalDate: string,
  bonusDeltaMl: number,
  db: SqlDatabasePort = getDb(),
): void {
  if (bonusDeltaMl <= 0) return;
  db.withTransactionSync(() => {
    ensureAndSyncDailySummaryHydration(logicalDate, db);
    db.runSync(
      `UPDATE daily_summaries
       SET hydration_workout_bonus_ml = hydration_workout_bonus_ml + ?
       WHERE logical_date = ?;`,
      [Math.round(bonusDeltaMl), logicalDate],
    );
    ensureAndSyncDailySummaryHydration(logicalDate, db);
  });
}

/** Reverts a workout bonus previously added (never below zero). Used by "Desfazer" on the summary. */
export function subtractWorkoutHydrationBonusForDate(
  logicalDate: string,
  bonusDeltaMl: number,
  db: SqlDatabasePort = getDb(),
): void {
  if (bonusDeltaMl <= 0) return;
  db.withTransactionSync(() => {
    ensureAndSyncDailySummaryHydration(logicalDate, db);
    db.runSync(
      `UPDATE daily_summaries
       SET hydration_workout_bonus_ml = MAX(0, hydration_workout_bonus_ml - ?)
       WHERE logical_date = ?;`,
      [Math.round(bonusDeltaMl), logicalDate],
    );
    ensureAndSyncDailySummaryHydration(logicalDate, db);
  });
}

export function ensureAndSyncDailySummaryHydration(
  logicalDate: string,
  db: SqlDatabasePort = getDb(),
  overrideBaseGoalMl?: number,
): void {
  const nowIso = new Date().toISOString();
  const baseGoalMl = overrideBaseGoalMl ?? getEffectiveHydrationBaseGoalMl(logicalDate, db);

  db.runSync(
    `INSERT OR IGNORE INTO daily_summaries
     (logical_date, hydration_base_goal_ml, workout_goal_snapshot_json, updated_at)
     VALUES (?, ?, '{}', ?);`,
    [logicalDate, baseGoalMl, nowIso],
  );

  if (overrideBaseGoalMl != null) {
    db.runSync(
      'UPDATE daily_summaries SET hydration_base_goal_ml = ? WHERE logical_date = ?;',
      [overrideBaseGoalMl, logicalDate],
    );
  }

  const sumRow = db.getFirstSync<{ totalEffective: number | null }>(
    'SELECT SUM(effective_ml) AS totalEffective FROM hydration_logs WHERE logical_date = ?;',
    [logicalDate],
  );
  const consumedMl = Number(sumRow?.totalEffective ?? 0);

  const summary = db.getFirstSync<{
    hydration_base_goal_ml: number;
    hydration_workout_bonus_ml: number;
  }>(
    'SELECT hydration_base_goal_ml, hydration_workout_bonus_ml FROM daily_summaries WHERE logical_date = ?;',
    [logicalDate],
  );
  const totalGoal =
    (summary?.hydration_base_goal_ml ?? baseGoalMl) +
    (summary?.hydration_workout_bonus_ml ?? 0);
  const met = consumedMl >= totalGoal && totalGoal > 0 ? 1 : 0;

  // Reads call this too (getHydrationProgressForDate): only write when something actually changed, so
  // browsing the calendar or refreshing the store doesn't rewrite the row (and its WAL page) every time.
  db.runSync(
    `UPDATE daily_summaries
     SET hydration_consumed_ml = ?,
         hydration_goal_met = ?,
         updated_at = ?
     WHERE logical_date = ?
       AND (hydration_consumed_ml IS NOT ? OR hydration_goal_met IS NOT ?);`,
    [consumedMl, met, nowIso, logicalDate, consumedMl, met],
  );
}

export function addHydrationLog(
  input: {
    logicalDate: string;
    loggedAtIso?: string;
    timezoneOffsetMin?: number;
    containerId?: string | null;
    containerNameSnapshot?: string | null;
    workoutSessionId?: string | null;
    beverageType?: BeverageType;
    value: number;
    unit: VolumeUnit;
    source?: HydrationLogSource;
  },
  db: SqlDatabasePort = getDb(),
): HydrationLog {
  const volumeMl = Math.max(
    VALIDATION_LIMITS.MIN_LOG_ML,
    Math.min(VALIDATION_LIMITS.MAX_LOG_ML, volumeToCanonicalMl(input.value, input.unit)),
  );
  const beverageType = input.beverageType ?? 'WATER';
  const factor = BEVERAGE_HYDRATION_FACTORS[beverageType] ?? 1.0;
  const effectiveMl = Math.round(volumeMl * factor);
  const loggedAt = input.loggedAtIso ?? new Date().toISOString();
  const tzOffset = input.timezoneOffsetMin ?? -new Date().getTimezoneOffset();
  const id = generateId('hlog');

  return db.withTransactionSync(() => {
    db.runSync(
      `INSERT INTO hydration_logs
       (id, logical_date, logged_at, timezone_offset_min, container_id, container_name_snapshot,
        workout_session_id, beverage_type, volume_ml, hydration_factor, effective_ml,
        original_value, original_unit, source)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        id,
        input.logicalDate,
        loggedAt,
        tzOffset,
        input.containerId ?? null,
        input.containerNameSnapshot ?? null,
        input.workoutSessionId ?? null,
        beverageType,
        volumeMl,
        factor,
        effectiveMl,
        input.value,
        input.unit,
        input.source ?? 'APP_QUICK',
      ],
    );

    ensureAndSyncDailySummaryHydration(input.logicalDate, db);

    return {
      id,
      logicalDate: input.logicalDate,
      loggedAt,
      timezoneOffsetMin: tzOffset,
      containerId: input.containerId ?? null,
      containerNameSnapshot: input.containerNameSnapshot ?? null,
      workoutSessionId: input.workoutSessionId ?? null,
      beverageType,
      volumeMl,
      hydrationFactor: factor,
      effectiveMl,
      originalValue: input.value,
      originalUnit: input.unit,
      source: input.source ?? 'APP_QUICK',
    };
  });
}

export function updateHydrationLog(
  id: string,
  patch: {
    value: number;
    unit: VolumeUnit;
    loggedAtIso?: string;
    beverageType?: BeverageType;
  },
  db: SqlDatabasePort = getDb(),
): void {
  db.withTransactionSync(() => {
    const existing = db.getFirstSync<{
      logical_date: string;
      logged_at: string;
      beverage_type: BeverageType;
    }>('SELECT logical_date, logged_at, beverage_type FROM hydration_logs WHERE id = ?;', [id]);
    if (!existing) return;

    const volumeMl = Math.max(
      VALIDATION_LIMITS.MIN_LOG_ML,
      Math.min(VALIDATION_LIMITS.MAX_LOG_ML, volumeToCanonicalMl(patch.value, patch.unit)),
    );
    const bev = patch.beverageType ?? existing.beverage_type ?? 'WATER';
    const factor = BEVERAGE_HYDRATION_FACTORS[bev] ?? 1.0;
    const effectiveMl = Math.round(volumeMl * factor);

    db.runSync(
      `UPDATE hydration_logs
       SET volume_ml = ?, hydration_factor = ?, effective_ml = ?, original_value = ?, original_unit = ?,
           beverage_type = ?, logged_at = ?
       WHERE id = ?;`,
      [
        volumeMl,
        factor,
        effectiveMl,
        patch.value,
        patch.unit,
        bev,
        patch.loggedAtIso ?? existing.logged_at,
        id,
      ],
    );

    ensureAndSyncDailySummaryHydration(existing.logical_date, db);
  });
}

export function deleteHydrationLog(id: string, db: SqlDatabasePort = getDb()): string | null {
  return db.withTransactionSync(() => {
    const existing = db.getFirstSync<{ logical_date: string }>(
      'SELECT logical_date FROM hydration_logs WHERE id = ?;',
      [id],
    );
    if (!existing) return null;

    db.runSync('DELETE FROM hydration_logs WHERE id = ?;', [id]);
    ensureAndSyncDailySummaryHydration(existing.logical_date, db);
    return existing.logical_date;
  });
}

export function getHydrationProgressForDate(
  logicalDate: string,
  db: SqlDatabasePort = getDb(),
): DailyHydrationProgress {
  ensureAndSyncDailySummaryHydration(logicalDate, db);

  const summary = db.getFirstSync<{
    hydration_base_goal_ml: number;
    hydration_workout_bonus_ml: number;
    hydration_consumed_ml: number;
  }>(
    `SELECT hydration_base_goal_ml, hydration_workout_bonus_ml, hydration_consumed_ml
     FROM daily_summaries
     WHERE logical_date = ?;`,
    [logicalDate],
  );

  const logRows = db.getAllSync<Record<string, unknown>>(
    `SELECT * FROM hydration_logs
     WHERE logical_date = ?
     ORDER BY logged_at DESC;`,
    [logicalDate],
  );

  const logs: HydrationLog[] = logRows.map((r) => ({
    id: String(r.id),
    logicalDate: String(r.logical_date),
    loggedAt: String(r.logged_at),
    timezoneOffsetMin: Number(r.timezone_offset_min ?? 0),
    containerId: (r.container_id as string | null) ?? null,
    containerNameSnapshot: (r.container_name_snapshot as string | null) ?? null,
    workoutSessionId: (r.workout_session_id as string | null) ?? null,
    beverageType: (r.beverage_type as BeverageType) ?? 'WATER',
    volumeMl: Number(r.volume_ml),
    hydrationFactor: Number(r.hydration_factor ?? 1.0),
    effectiveMl: Number(r.effective_ml),
    originalValue: Number(r.original_value),
    originalUnit: (r.original_unit as VolumeUnit) ?? 'ml',
    source: (r.source as HydrationLogSource) ?? 'APP_QUICK',
  }));

  const baseGoalMl = summary?.hydration_base_goal_ml ?? 2_200;
  const workoutBonusMl = summary?.hydration_workout_bonus_ml ?? 0;
  const totalGoalMl = Math.max(1, baseGoalMl + workoutBonusMl);
  const consumedEffectiveMl = summary?.hydration_consumed_ml ?? 0;
  const remainingMl = Math.max(0, totalGoalMl - consumedEffectiveMl);
  const excessMl = Math.max(0, consumedEffectiveMl - totalGoalMl);
  const percentage = Math.round((consumedEffectiveMl / totalGoalMl) * 100);

  return {
    logicalDate,
    baseGoalMl,
    workoutBonusMl,
    totalGoalMl,
    consumedEffectiveMl,
    remainingMl,
    excessMl,
    percentage,
    goalMet: consumedEffectiveMl >= totalGoalMl,
    logs,
  };
}
