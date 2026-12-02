import * as Crypto from 'expo-crypto';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { z } from 'zod';
import {
  getWorkoutById,
  upsertWorkout,
  type Workout,
  type WorkoutCategory,
} from '@/entities/workout';
import {
  BACKFILL_NOTIFICATION_CONTAINERS_SQL,
  CURRENT_DB_SCHEMA_VERSION,
} from '@/shared/db/schema';
import {
  getDb,
  type SqlDatabasePort,
} from '@/shared/db/client';

export const BACKUP_MAGIC = 'PINGO_BACKUP';
export const SUPPORTED_BACKUP_FORMAT_VERSION = 1;
export const WORKOUT_PRESET_MAGIC = 'PINGO_WORKOUT_PRESET';

const BackupMagicSchema = z.literal([BACKUP_MAGIC, 'HYDROTEMPO_BACKUP']);

const BackupPayloadSchema = z.object({
  userProfile: z.array(z.record(z.string(), z.unknown())).min(1),
  appSettings: z.array(z.record(z.string(), z.unknown())).min(1),
  workouts: z.array(z.record(z.string(), z.unknown())),
  workoutBlocks: z.array(z.record(z.string(), z.unknown())),
  workoutBlockExercises: z.array(z.record(z.string(), z.unknown())),
  workoutSessions: z.array(z.record(z.string(), z.unknown())),
  hydrationContainers: z.array(z.record(z.string(), z.unknown())),
  hydrationLogs: z.array(z.record(z.string(), z.unknown())),
  hydrationGoals: z.array(z.record(z.string(), z.unknown())),
  workoutGoals: z.array(z.record(z.string(), z.unknown())),
  dailySummaries: z.array(z.record(z.string(), z.unknown())),
  // Focus module (schema v3). Optional so backups made before it still restore.
  focusSettings: z.array(z.record(z.string(), z.unknown())).default([]),
  focusGoals: z.array(z.record(z.string(), z.unknown())).default([]),
  focusTasks: z.array(z.record(z.string(), z.unknown())).default([]),
  focusSessions: z.array(z.record(z.string(), z.unknown())).default([]),
  focusCompanion: z.array(z.record(z.string(), z.unknown())).default([]),
  focusInventory: z.array(z.record(z.string(), z.unknown())).default([]),
});

const BackupEnvelopeSchema = z.object({
  magic: BackupMagicSchema,
  formatVersion: z.number().int().positive(),
  dbSchemaVersion: z.number().int().positive(),
  exportedAt: z.string(),
  sha256: z.string().min(32),
  payload: BackupPayloadSchema,
});

export type BackupEnvelope = z.infer<typeof BackupEnvelopeSchema>;

export async function computePayloadSha256(payloadJson: string): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, payloadJson);
}

export async function buildBackupJsonString(
  db: SqlDatabasePort = getDb(),
): Promise<string> {
  const payload: z.infer<typeof BackupPayloadSchema> = {
    userProfile: db.getAllSync('SELECT * FROM user_profile;'),
    appSettings: db.getAllSync('SELECT * FROM app_settings;'),
    workouts: db.getAllSync('SELECT * FROM workouts;'),
    workoutBlocks: db.getAllSync('SELECT * FROM workout_blocks;'),
    workoutBlockExercises: db.getAllSync('SELECT * FROM workout_block_exercises;'),
    workoutSessions: db.getAllSync('SELECT * FROM workout_sessions;'),
    hydrationContainers: db.getAllSync('SELECT * FROM hydration_containers;'),
    hydrationLogs: db.getAllSync('SELECT * FROM hydration_logs;'),
    hydrationGoals: db.getAllSync('SELECT * FROM hydration_goals;'),
    workoutGoals: db.getAllSync('SELECT * FROM workout_goals;'),
    dailySummaries: db.getAllSync('SELECT * FROM daily_summaries;'),
    focusSettings: db.getAllSync('SELECT * FROM focus_settings;'),
    focusGoals: db.getAllSync('SELECT * FROM focus_goals;'),
    focusTasks: db.getAllSync('SELECT * FROM focus_tasks;'),
    focusSessions: db.getAllSync('SELECT * FROM focus_sessions;'),
    focusCompanion: db.getAllSync('SELECT * FROM focus_companion;'),
    focusInventory: db.getAllSync('SELECT * FROM focus_inventory;'),
  };

  const canonicalPayloadJson = JSON.stringify(payload);
  const sha256 = await computePayloadSha256(canonicalPayloadJson);

  const envelope: BackupEnvelope = {
    magic: BACKUP_MAGIC,
    formatVersion: SUPPORTED_BACKUP_FORMAT_VERSION,
    dbSchemaVersion: CURRENT_DB_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    sha256,
    payload,
  };

  return JSON.stringify(envelope, null, 2);
}

/**
 * 4-Barrier Backup Validator & Atomic Restorer (`RN-027`, `CC-022`, `CA-051`).
 */
export async function validateAndRestoreBackupJson(
  rawJson: string,
  db?: SqlDatabasePort,
): Promise<{ ok: true; workoutsCount: number; logsCount: number } | { ok: false; reason: string }> {
  if (!rawJson || rawJson.length > 25 * 1024 * 1024) {
    return { ok: false, reason: 'SIZE_OR_EMPTY' };
  }

  let parsedUnknown: unknown;
  try {
    parsedUnknown = JSON.parse(rawJson);
  } catch {
    return { ok: false, reason: 'INVALID_JSON' };
  }

  // Barrier 1 & 2: Magic & Format Version check
  if (
    typeof parsedUnknown !== 'object' ||
    parsedUnknown === null ||
    !BackupMagicSchema.safeParse((parsedUnknown as { magic?: unknown }).magic).success
  ) {
    return { ok: false, reason: 'UNRECOGNIZED_HEADER' };
  }

  const fmtVer = Number((parsedUnknown as { formatVersion?: unknown }).formatVersion);
  if (!Number.isInteger(fmtVer) || fmtVer > SUPPORTED_BACKUP_FORMAT_VERSION) {
    return { ok: false, reason: 'UNSUPPORTED_FUTURE_VERSION' };
  }

  // Barrier 3: Zod Structural Schema Validation
  const zodResult = BackupEnvelopeSchema.safeParse(parsedUnknown);
  if (!zodResult.success) {
    return { ok: false, reason: 'SCHEMA_VALIDATION_FAILED' };
  }

  const envelope = zodResult.data;

  // Barrier 4: Cryptographic SHA-256 Checksum Integrity
  // The checksum covers the payload exactly as written, before defaults were filled in.
  const writtenPayload = (parsedUnknown as { payload?: unknown }).payload;
  const expectedHash = await computePayloadSha256(JSON.stringify(writtenPayload));
  if (expectedHash.toLowerCase() !== envelope.sha256.toLowerCase()) {
    return { ok: false, reason: 'CHECKSUM_MISMATCH' };
  }

  // Atomic All-or-Nothing SQLite Transaction
  const targetDb = db ?? getDb();
  try {
    targetDb.withTransactionSync(() => {
      targetDb.runSync('DELETE FROM focus_sessions;');
      targetDb.runSync('DELETE FROM focus_tasks;');
      targetDb.runSync('DELETE FROM focus_goals;');
      targetDb.runSync('DELETE FROM focus_settings;');
      targetDb.runSync('DELETE FROM focus_companion;');
      targetDb.runSync('DELETE FROM focus_inventory;');
      targetDb.runSync('DELETE FROM hydration_logs;');
      targetDb.runSync('DELETE FROM workout_sessions;');
      targetDb.runSync('DELETE FROM workout_block_exercises;');
      targetDb.runSync('DELETE FROM workout_blocks;');
      targetDb.runSync('DELETE FROM workouts;');
      targetDb.runSync('DELETE FROM hydration_containers;');
      targetDb.runSync('DELETE FROM hydration_goals;');
      targetDb.runSync('DELETE FROM workout_goals;');
      targetDb.runSync('DELETE FROM daily_summaries;');
      targetDb.runSync('DELETE FROM user_profile;');
      targetDb.runSync('DELETE FROM app_settings;');

      insertGenericRows(targetDb, 'user_profile', envelope.payload.userProfile);
      insertGenericRows(targetDb, 'app_settings', envelope.payload.appSettings);
      insertGenericRows(targetDb, 'workouts', envelope.payload.workouts);
      insertGenericRows(targetDb, 'workout_blocks', envelope.payload.workoutBlocks);
      insertGenericRows(targetDb, 'workout_block_exercises', envelope.payload.workoutBlockExercises);
      insertGenericRows(targetDb, 'hydration_containers', envelope.payload.hydrationContainers);
      // Backups made before the per-cup notification option keep the old reminder buttons (first two cups).
      if (!envelope.payload.hydrationContainers.some((r) => 'show_in_notifications' in r)) {
        targetDb.execSync(BACKFILL_NOTIFICATION_CONTAINERS_SQL);
      }
      insertGenericRows(targetDb, 'hydration_goals', envelope.payload.hydrationGoals);
      insertGenericRows(targetDb, 'workout_goals', envelope.payload.workoutGoals);
      insertGenericRows(targetDb, 'workout_sessions', envelope.payload.workoutSessions);
      insertGenericRows(targetDb, 'hydration_logs', envelope.payload.hydrationLogs);
      insertGenericRows(targetDb, 'daily_summaries', envelope.payload.dailySummaries);
      insertGenericRows(targetDb, 'focus_settings', envelope.payload.focusSettings);
      insertGenericRows(targetDb, 'focus_goals', envelope.payload.focusGoals);
      insertGenericRows(targetDb, 'focus_tasks', envelope.payload.focusTasks);
      insertGenericRows(targetDb, 'focus_sessions', envelope.payload.focusSessions);
      insertGenericRows(targetDb, 'focus_companion', envelope.payload.focusCompanion);
      insertGenericRows(targetDb, 'focus_inventory', envelope.payload.focusInventory);
    });

    return {
      ok: true,
      workoutsCount: envelope.payload.workouts.length,
      logsCount: envelope.payload.hydrationLogs.length,
    };
  } catch {
    return { ok: false, reason: 'SQLITE_TRANSACTION_ROLLED_BACK' };
  }
}

function insertGenericRows(
  db: SqlDatabasePort,
  tableName: string,
  rows: Record<string, unknown>[],
): void {
  for (const row of rows) {
    const keys = Object.keys(row).filter((k) => /^[a-z_0-9]+$/i.test(k));
    if (keys.length === 0) continue;
    const placeholders = keys.map(() => '?').join(', ');
    const values = keys.map((k) => {
      const v = row[k];
      if (v === null || v === undefined) return null;
      if (typeof v === 'boolean') return v ? 1 : 0;
      if (typeof v === 'number' || typeof v === 'string') return v;
      return JSON.stringify(v);
    });
    db.runSync(
      `INSERT INTO ${tableName} (${keys.join(', ')}) VALUES (${placeholders});`,
      values,
    );
  }
}

export async function exportFullBackupFile(
  db: SqlDatabasePort = getDb(),
): Promise<boolean> {
  const jsonContent = await buildBackupJsonString(db);
  const datePart = new Date().toISOString().slice(0, 10);
  const file = new File(Paths.cache, `pingo-backup-${datePart}.json`);
  file.write(jsonContent);

  const nowIso = new Date().toISOString();
  db.runSync('UPDATE app_settings SET last_backup_at = ? WHERE id = 1;', [nowIso]);

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, {
      mimeType: 'application/json',
      dialogTitle: 'Pingo Backup',
    });
  }
  return true;
}

export async function pickAndImportBackupFile(
  db: SqlDatabasePort = getDb(),
): Promise<{ ok: true; workoutsCount: number; logsCount: number } | { ok: false; reason: string } | null> {
  const picked = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
  });
  if (picked.canceled || !picked.assets?.[0]?.uri) return null;

  const pickedFile = new File(picked.assets[0].uri);
  const content = await pickedFile.text();
  return validateAndRestoreBackupJson(content, db);
}

export async function exportHistoryCsvFile(
  db: SqlDatabasePort = getDb(),
): Promise<boolean> {
  const summaries = db.getAllSync<Record<string, unknown>>(
    `SELECT d.*, f.focus_ms, f.focus_completed FROM daily_summaries d
         LEFT JOIN (
           SELECT logical_date, SUM(actual_ms) AS focus_ms,
                  SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END) AS focus_completed
           FROM focus_sessions WHERE kind = 'FOCUS' GROUP BY logical_date
         ) f ON f.logical_date = d.logical_date
         ORDER BY d.logical_date DESC;`,
  );
  const header =
    'logical_date,hydration_consumed_ml,hydration_base_goal_ml,hydration_workout_bonus_ml,hydration_goal_met,workout_sessions_count,workout_active_minutes,workout_day_status' +
    ',focus_minutes,focus_sessions_completed' +
    '\n';
  const lines = summaries.map((r) =>
    [
      r.logical_date,
      r.hydration_consumed_ml,
      r.hydration_base_goal_ml,
      r.hydration_workout_bonus_ml,
      r.hydration_goal_met,
      r.workout_sessions_count,
      Math.round(Number(r.workout_active_ms ?? 0) / 60_000),
      r.workout_day_status,
      Math.round(Number(r.focus_ms ?? 0) / 60_000),
      Number(r.focus_completed ?? 0),
    ].join(','),
  );

  const csv = header + lines.join('\n');
  const datePart = new Date().toISOString().slice(0, 10);
  const file = new File(Paths.cache, `pingo-history-${datePart}.csv`);
  file.write(csv);

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, {
      mimeType: 'text/csv',
      dialogTitle: 'Pingo CSV History',
    });
  }
  return true;
}

export async function exportWorkoutPresetFile(
  workoutId: string,
  db: SqlDatabasePort = getDb(),
): Promise<boolean> {
  const workout = getWorkoutById(workoutId, db);
  if (!workout) return false;
  const preset = {
    magic: WORKOUT_PRESET_MAGIC,
    version: 1,
    workout: {
      name: workout.name,
      category: workout.category,
      notes: workout.notes,
      overrides: workout.overrides,
      blocks: workout.blocks,
    },
  };
  const safeSlug = workout.name.replace(/[^a-z0-9]/gi, '-').toLowerCase().slice(0, 30) || 'workout';
  const file = new File(Paths.cache, `${safeSlug}.pingo-workout.json`);
  file.write(JSON.stringify(preset, null, 2));

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, {
      mimeType: 'application/json',
    });
  }
  return true;
}

const WorkoutPresetSchema = z.object({
  magic: z.literal([WORKOUT_PRESET_MAGIC, 'HYDROTEMPO_WORKOUT_PRESET']),
  version: z.number(),
  workout: z.object({
    name: z.string().min(1).max(80),
    category: z.string(),
    notes: z.string().nullable().optional(),
    blocks: z
      .array(
        z.object({
          name: z.string(),
          blockMode: z.enum(['CONTINUOUS', 'INTERVAL', 'CIRCUIT']),
          prepDurationMs: z.number().nonnegative(),
          workDurationMs: z.number().positive(),
          restDurationMs: z.number().nonnegative(),
          setsCount: z.number().int().positive(),
          cyclesCount: z.number().int().positive(),
          cycleRestDurationMs: z.number().nonnegative(),
          blockRestDurationMs: z.number().nonnegative(),
          exercises: z
            .array(
              z.object({
                id: z.string().optional().default('ex'),
                setOrder: z.number().int().nonnegative(),
                exerciseName: z.string(),
                customWorkDurationMs: z.number().nullable().optional(),
              }),
            )
            .optional()
            .default([]),
        }),
      )
      .min(1),
  }),
});

export function importWorkoutPresetJson(
  rawJson: string,
  db: SqlDatabasePort = getDb(),
): Workout | null {
  try {
    const parsed = WorkoutPresetSchema.safeParse(JSON.parse(rawJson));
    if (!parsed.success) return null;
    const w = parsed.data.workout;
    return upsertWorkout(
      {
        name: w.name,
        category: w.category as WorkoutCategory,
        notes: w.notes ?? null,
        blocks: w.blocks,
      },
      db,
    );
  } catch {
    return null;
  }
}

export { clearHistorySelective, getLocalDataStats, performFactoryReset } from './local';
