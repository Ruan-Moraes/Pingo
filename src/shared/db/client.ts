import * as SQLite from 'expo-sqlite';
import { generateId } from '@/shared/lib/id';
import { toCalendarDateKey } from '@/shared/lib/logicalDate';
import { MIGRATIONS } from './schema';

export type SqlBindParam = string | number | null;

export interface SqlDatabasePort {
  execSync(source: string): void;
  runSync(source: string, params?: SqlBindParam[]): { changes: number; lastInsertRowId: number };
  getFirstSync<T>(source: string, params?: SqlBindParam[]): T | null;
  getAllSync<T>(source: string, params?: SqlBindParam[]): T[];
  withTransactionSync<T>(fn: () => T): T;
}

let activeDb: SqlDatabasePort | null = null;

function wrapExpoSqlite(db: SQLite.SQLiteDatabase): SqlDatabasePort {
  return {
    execSync: (sql) => db.execSync(sql),
    runSync: (sql, params = []) => db.runSync(sql, params),
    getFirstSync: <T>(sql: string, params: SqlBindParam[] = []) =>
      db.getFirstSync<T>(sql, params) ?? null,
    getAllSync: <T>(sql: string, params: SqlBindParam[] = []) => db.getAllSync<T>(sql, params),
    withTransactionSync: <T>(fn: () => T): T => {
      let result!: T;
      db.withTransactionSync(() => {
        result = fn();
      });
      return result;
    },
  };
}

/** Allows injecting a test SQLite adapter in Jest integration suites (`RNF-015`). */
export function setDatabaseAdapterForTesting(adapter: SqlDatabasePort | null): void {
  activeDb = adapter;
}

export function getDb(): SqlDatabasePort {
  if (activeDb) return activeDb;

  const expoDb = SQLite.openDatabaseSync('hydrotempo.db');
  expoDb.execSync('PRAGMA journal_mode = WAL;');
  expoDb.execSync('PRAGMA foreign_keys = ON;');
  expoDb.execSync('PRAGMA busy_timeout = 2000;');
  expoDb.execSync('PRAGMA synchronous = NORMAL;');

  const wrapped = wrapExpoSqlite(expoDb);
  activeDb = wrapped;
  runMigrationsAndSeed(wrapped);
  return wrapped;
}

export function runMigrationsAndSeed(
  db: SqlDatabasePort,
  initialLocale: 'pt-BR' | 'en-US' | 'es-ES' = 'pt-BR',
): void {
  db.execSync(`
    CREATE TABLE IF NOT EXISTS __schema_migrations (
      version INTEGER PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  const appliedRows = db.getAllSync<{ version: number }>(
    'SELECT version FROM __schema_migrations ORDER BY version ASC;',
  );
  const appliedSet = new Set(appliedRows.map((r) => r.version));
  const nowIso = new Date().toISOString();

  for (const migration of MIGRATIONS) {
    if (!appliedSet.has(migration.version)) {
      db.withTransactionSync(() => {
        db.execSync(migration.upSql);
        db.runSync(
          'INSERT INTO __schema_migrations (version, name, applied_at) VALUES (?, ?, ?);',
          [migration.version, migration.name, nowIso],
        );
      });
    }
  }

  seedInitialDefaultsIfEmpty(db, initialLocale);
}

const TEMPLATE_LABELS = {
  'pt-BR': {
    containers: [
      { name: 'Copo Pequeno', icon: 'cup', ml: 200, color: '#38BDF8', workout: 0 },
      { name: 'Copo 250 ml', icon: 'glass', ml: 250, color: '#0284C7', workout: 0 },
      { name: 'Caneca 350 ml', icon: 'mug', ml: 350, color: '#0EA5E9', workout: 0 },
      { name: 'Garrafa 500 ml', icon: 'bottle', ml: 500, color: '#059669', workout: 0 },
      { name: 'Squeeze Treino', icon: 'sport_bottle', ml: 750, color: '#10B981', workout: 1 },
      { name: 'Garrafa 1 L', icon: 'jug', ml: 1000, color: '#6366F1', workout: 0 },
    ],
    workouts: [
      {
        name: 'Tabata Clássico 4 min',
        category: 'TABATA',
        notes: 'Protocolo oficial Izumi Tabata: 8 séries de 20s em intensidade máxima por 10s de descanso.',
        blocks: [
          {
            name: 'Tabata Principal',
            mode: 'INTERVAL',
            prepMs: 10_000,
            workMs: 20_000,
            restMs: 10_000,
            sets: 8,
            cycles: 1,
            cycleRestMs: 0,
            blockRestMs: 0,
          },
        ],
      },
      {
        name: 'Treino Completo 60 min (Corda + Calistenia + Alongamento)',
        category: 'FUNCTIONAL',
        notes: 'Sessão composta em 3 blocos sequenciais: cárdio contínuo, força intervalada e mobilidade.',
        blocks: [
          {
            name: 'Pular Corda',
            mode: 'CONTINUOUS',
            prepMs: 10_000,
            workMs: 30 * 60_000,
            restMs: 0,
            sets: 1,
            cycles: 1,
            cycleRestMs: 0,
            blockRestMs: 60_000,
          },
          {
            name: 'Circuito de Calistenia',
            mode: 'CIRCUIT',
            prepMs: 5_000,
            workMs: 40_000,
            restMs: 20_000,
            sets: 5,
            cycles: 3,
            cycleRestMs: 30_000,
            blockRestMs: 45_000,
            exercises: ['Flexão de Braços', 'Agachamento Explosivo', 'Barra ou Remada', 'Afundo Alternado', 'Prancha Abdominal'],
          },
          {
            name: 'Alongamento e Mobilidade',
            mode: 'CONTINUOUS',
            prepMs: 5_000,
            workMs: 13 * 60_000,
            restMs: 0,
            sets: 1,
            cycles: 1,
            cycleRestMs: 0,
            blockRestMs: 0,
          },
        ],
      },
      {
        name: 'HIIT Queima Rápida 15 min',
        category: 'HIIT',
        notes: '3 ciclos intensos de 4 exercícios (40s esforço / 20s descanso).',
        blocks: [
          {
            name: 'Aquecimento Dinâmico',
            mode: 'CONTINUOUS',
            prepMs: 5_000,
            workMs: 2 * 60_000,
            restMs: 0,
            sets: 1,
            cycles: 1,
            cycleRestMs: 0,
            blockRestMs: 30_000,
          },
          {
            name: 'Bloco HIIT Principal',
            mode: 'CIRCUIT',
            prepMs: 5_000,
            workMs: 40_000,
            restMs: 20_000,
            sets: 4,
            cycles: 3,
            cycleRestMs: 30_000,
            blockRestMs: 0,
            exercises: ['Polichinelos', 'Burpees', 'Corrida Estacionária Alta', 'Mountain Climbers'],
          },
        ],
      },
    ],
  },
  'en-US': {
    containers: [
      { name: 'Small Cup', icon: 'cup', ml: 200, color: '#38BDF8', workout: 0 },
      { name: 'Glass 250 ml', icon: 'glass', ml: 250, color: '#0284C7', workout: 0 },
      { name: 'Mug 350 ml', icon: 'mug', ml: 350, color: '#0EA5E9', workout: 0 },
      { name: 'Bottle 500 ml', icon: 'bottle', ml: 500, color: '#059669', workout: 0 },
      { name: 'Gym Squeeze', icon: 'sport_bottle', ml: 750, color: '#10B981', workout: 1 },
      { name: 'Bottle 1 L', icon: 'jug', ml: 1000, color: '#6366F1', workout: 0 },
    ],
    workouts: [
      {
        name: 'Classic Tabata 4 min',
        category: 'TABATA',
        notes: '8 rounds of 20s all-out effort and 10s rest.',
        blocks: [
          {
            name: 'Tabata Core',
            mode: 'INTERVAL',
            prepMs: 10_000,
            workMs: 20_000,
            restMs: 10_000,
            sets: 8,
            cycles: 1,
            cycleRestMs: 0,
            blockRestMs: 0,
          },
        ],
      },
      {
        name: 'Full 60m Session (Jump Rope + Calisthenics + Stretch)',
        category: 'FUNCTIONAL',
        notes: 'Compound 3-block session combining cardio, bodyweight circuit and mobility.',
        blocks: [
          {
            name: 'Jump Rope',
            mode: 'CONTINUOUS',
            prepMs: 10_000,
            workMs: 30 * 60_000,
            restMs: 0,
            sets: 1,
            cycles: 1,
            cycleRestMs: 0,
            blockRestMs: 60_000,
          },
          {
            name: 'Calisthenics Circuit',
            mode: 'CIRCUIT',
            prepMs: 5_000,
            workMs: 40_000,
            restMs: 20_000,
            sets: 5,
            cycles: 3,
            cycleRestMs: 30_000,
            blockRestMs: 45_000,
            exercises: ['Push-Ups', 'Jump Squats', 'Pull-Ups / Rows', 'Alternating Lunges', 'Core Plank'],
          },
          {
            name: 'Cooldown Stretch',
            mode: 'CONTINUOUS',
            prepMs: 5_000,
            workMs: 13 * 60_000,
            restMs: 0,
            sets: 1,
            cycles: 1,
            cycleRestMs: 0,
            blockRestMs: 0,
          },
        ],
      },
      {
        name: '15m Fast Burn HIIT',
        category: 'HIIT',
        notes: 'Warm-up + 3 intense cycles of 4 bodyweight exercises.',
        blocks: [
          {
            name: 'Dynamic Warm-Up',
            mode: 'CONTINUOUS',
            prepMs: 5_000,
            workMs: 2 * 60_000,
            restMs: 0,
            sets: 1,
            cycles: 1,
            cycleRestMs: 0,
            blockRestMs: 30_000,
          },
          {
            name: 'Main HIIT Circuit',
            mode: 'CIRCUIT',
            prepMs: 5_000,
            workMs: 40_000,
            restMs: 20_000,
            sets: 4,
            cycles: 3,
            cycleRestMs: 30_000,
            blockRestMs: 0,
            exercises: ['Jumping Jacks', 'Burpees', 'High Knees', 'Mountain Climbers'],
          },
        ],
      },
    ],
  },
  'es-ES': {
    containers: [
      { name: 'Vaso Pequeño', icon: 'cup', ml: 200, color: '#38BDF8', workout: 0 },
      { name: 'Vaso 250 ml', icon: 'glass', ml: 250, color: '#0284C7', workout: 0 },
      { name: 'Taza 350 ml', icon: 'mug', ml: 350, color: '#0EA5E9', workout: 0 },
      { name: 'Botella 500 ml', icon: 'bottle', ml: 500, color: '#059669', workout: 0 },
      { name: 'Botella Entreno', icon: 'sport_bottle', ml: 750, color: '#10B981', workout: 1 },
      { name: 'Botella 1 L', icon: 'jug', ml: 1000, color: '#6366F1', workout: 0 },
    ],
    workouts: [
      {
        name: 'Tabata Clásico 4 min',
        category: 'TABATA',
        notes: '8 series de 20s de esfuerzo máximo y 10s de descanso.',
        blocks: [
          {
            name: 'Tabata Principal',
            mode: 'INTERVAL',
            prepMs: 10_000,
            workMs: 20_000,
            restMs: 10_000,
            sets: 8,
            cycles: 1,
            cycleRestMs: 0,
            blockRestMs: 0,
          },
        ],
      },
      {
        name: 'Entreno Completo 60m (Cuerda + Calistenia + Estiramiento)',
        category: 'FUNCTIONAL',
        notes: 'Sesión compuesta de 3 bloques secuenciales.',
        blocks: [
          {
            name: 'Saltar la Cuerda',
            mode: 'CONTINUOUS',
            prepMs: 10_000,
            workMs: 30 * 60_000,
            restMs: 0,
            sets: 1,
            cycles: 1,
            cycleRestMs: 0,
            blockRestMs: 60_000,
          },
          {
            name: 'Circuito de Calistenia',
            mode: 'CIRCUIT',
            prepMs: 5_000,
            workMs: 40_000,
            restMs: 20_000,
            sets: 5,
            cycles: 3,
            cycleRestMs: 30_000,
            blockRestMs: 45_000,
            exercises: ['Flexiones', 'Sentadillas con Salto', 'Dominadas / Remo', 'Zancadas', 'Plancha'],
          },
          {
            name: 'Estiramiento y Movilidad',
            mode: 'CONTINUOUS',
            prepMs: 5_000,
            workMs: 13 * 60_000,
            restMs: 0,
            sets: 1,
            cycles: 1,
            cycleRestMs: 0,
            blockRestMs: 0,
          },
        ],
      },
      {
        name: 'HIIT Quema Rápida 15 min',
        category: 'HIIT',
        notes: 'Calentamiento + 3 ciclos intensos de 4 ejercicios.',
        blocks: [
          {
            name: 'Calentamiento Dinámico',
            mode: 'CONTINUOUS',
            prepMs: 5_000,
            workMs: 2 * 60_000,
            restMs: 0,
            sets: 1,
            cycles: 1,
            cycleRestMs: 0,
            blockRestMs: 30_000,
          },
          {
            name: 'Circuito HIIT',
            mode: 'CIRCUIT',
            prepMs: 5_000,
            workMs: 40_000,
            restMs: 20_000,
            sets: 4,
            cycles: 3,
            cycleRestMs: 30_000,
            blockRestMs: 0,
            exercises: ['Jumping Jacks', 'Burpees', 'Rodillas Arriba', 'Escaladores'],
          },
        ],
      },
    ],
  },
} as const;

export function seedInitialDefaultsIfEmpty(
  db: SqlDatabasePort,
  locale: 'pt-BR' | 'en-US' | 'es-ES' = 'pt-BR',
): void {
  const existingSettings = db.getFirstSync<{ id: number }>(
    'SELECT id FROM app_settings WHERE id = 1;',
  );
  if (existingSettings) return;

  const nowIso = new Date().toISOString();
  const initialGoalDate = '2000-01-01'; // Baseline effective date so retroactive logs also find a valid goal
  const todayKey = toCalendarDateKey(new Date());
  const copy = TEMPLATE_LABELS[locale] ?? TEMPLATE_LABELS['pt-BR'];

  db.withTransactionSync(() => {
    db.runSync(
      `INSERT INTO user_profile (id, biological_sex, activity_level, wake_time_min, sleep_time_min, day_rollover_mode, updated_at)
       VALUES (1, 'UNSPECIFIED', 'LIGHT', 420, 1380, 'AUTO_SLEEP', ?);`,
      [nowIso],
    );

    db.runSync(
      `INSERT INTO app_settings (id, updated_at) VALUES (1, ?);`,
      [nowIso],
    );

    db.runSync(
      `INSERT INTO hydration_goals (id, effective_from_date, base_goal_ml, goal_mode, original_value, original_unit, created_at)
       VALUES (?, ?, 2200, 'CALCULATED', 2200, 'ml', ?);`,
      [generateId('hgoal'), initialGoalDate, nowIso],
    );

    db.runSync(
      `INSERT INTO workout_goals (id, effective_from_date, goal_type, target_value, completion_criteria, min_valid_minutes, rest_days_mask, created_at)
       VALUES (?, ?, 'WEEKLY_SESSIONS', 4, 'PCT_80', 15, 1, ?);`,
      [generateId('wgoal'), initialGoalDate, nowIso],
    );

    db.runSync(
      `INSERT OR IGNORE INTO daily_summaries (logical_date, hydration_base_goal_ml, workout_goal_snapshot_json, updated_at)
       VALUES (?, 2200, '{"goalType":"WEEKLY_SESSIONS","targetValue":4}', ?);`,
      [todayKey, nowIso],
    );

    copy.containers.forEach((c, idx) => {
      db.runSync(
        `INSERT INTO hydration_containers
         (id, name, icon_key, color_hex, capacity_ml, original_value, original_unit, is_workout_default, sort_order, show_in_notifications)
         VALUES (?, ?, ?, ?, ?, ?, 'ml', ?, ?, ?);`,
        // The first two cups start as the reminder's quick-log buttons.
        [generateId('cnt'), c.name, c.icon, c.color, c.ml, c.ml, c.workout, idx, idx < 2 ? 1 : 0],
      );
    });

    copy.workouts.forEach((w, wIdx) => {
      const workoutId = generateId('wrk');
      let totalMs = 0;

      w.blocks.forEach((b, bIdx) => {
        const cycleWorkAndRest =
          b.sets * b.workMs + Math.max(0, b.sets - 1) * b.restMs;
        const blockTotal =
          b.prepMs +
          b.cycles * cycleWorkAndRest +
          Math.max(0, b.cycles - 1) * b.cycleRestMs +
          (bIdx < w.blocks.length - 1 ? b.blockRestMs : 0);
        totalMs += blockTotal;
      });

      db.runSync(
        `INSERT INTO workouts
         (id, name, category, notes, is_favorite, is_template, sort_order, cached_total_duration_ms, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?);`,
        [
          workoutId,
          w.name,
          w.category,
          w.notes,
          wIdx === 0 ? 1 : 0,
          wIdx,
          totalMs,
          nowIso,
          nowIso,
        ],
      );

      w.blocks.forEach((b, bIdx) => {
        const blockId = generateId('blk');
        db.runSync(
          `INSERT INTO workout_blocks
           (id, workout_id, sort_order, name, block_mode, prep_duration_ms, work_duration_ms, rest_duration_ms, sets_count, cycles_count, cycle_rest_duration_ms, block_rest_duration_ms)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
          [
            blockId,
            workoutId,
            bIdx,
            b.name,
            b.mode,
            b.prepMs,
            b.workMs,
            b.restMs,
            b.sets,
            b.cycles,
            b.cycleRestMs,
            bIdx < w.blocks.length - 1 ? b.blockRestMs : 0,
          ],
        );

        if ('exercises' in b && Array.isArray(b.exercises)) {
          b.exercises.forEach((exName, exIdx) => {
            db.runSync(
              `INSERT INTO workout_block_exercises (id, block_id, set_order, exercise_name)
               VALUES (?, ?, ?, ?);`,
              [generateId('bex'), blockId, exIdx, exName],
            );
          });
        }
      });
    });
  });
}
