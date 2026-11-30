/**
 * Local data operations used outside the backup screens (store, settings). Kept apart from `index.ts`
 * so importing them doesn't load `zod`, the file system and the document picker at startup (PERF-010).
 */
import { getDb, seedInitialDefaultsIfEmpty, type SqlDatabasePort } from '@/shared/db/client';
import { KV_KEYS, kvStore } from '@/shared/lib/kvStore';

export function clearHistorySelective(db: SqlDatabasePort = getDb()): void {
  db.withTransactionSync(() => {
    db.runSync('DELETE FROM hydration_logs;');
    db.runSync('DELETE FROM workout_sessions;');
    db.runSync('DELETE FROM daily_summaries;');
    db.runSync('DELETE FROM focus_sessions;');
    db.runSync('UPDATE focus_tasks SET completed_pomodoros = 0;');
  });
}

export function performFactoryReset(
  locale: 'pt-BR' | 'en-US' | 'es-ES' = 'pt-BR',
  db: SqlDatabasePort = getDb(),
): void {
  db.withTransactionSync(() => {
    db.runSync('DELETE FROM hydration_logs;');
    db.runSync('DELETE FROM workout_sessions;');
    db.runSync('DELETE FROM workout_block_exercises;');
    db.runSync('DELETE FROM workout_blocks;');
    db.runSync('DELETE FROM workouts;');
    db.runSync('DELETE FROM hydration_containers;');
    db.runSync('DELETE FROM hydration_goals;');
    db.runSync('DELETE FROM workout_goals;');
    db.runSync('DELETE FROM daily_summaries;');
    db.runSync('DELETE FROM user_profile;');
    db.runSync('DELETE FROM app_settings;');
    db.runSync('DELETE FROM focus_sessions;');
    db.runSync('DELETE FROM focus_tasks;');
    db.runSync('DELETE FROM focus_goals;');
    db.runSync('DELETE FROM focus_settings;');
    db.runSync('DELETE FROM focus_companion;');
    db.runSync('DELETE FROM focus_inventory;');
  });
  kvStore.remove(KV_KEYS.ACTIVE_WORKOUT_CHECKPOINT);
  kvStore.remove(KV_KEYS.ACTIVE_FOCUS_CHECKPOINT);
  kvStore.remove(KV_KEYS.FOCUS_SELECTED_TASK);
  kvStore.remove(KV_KEYS.BOOT_PREFS);
  seedInitialDefaultsIfEmpty(db, locale);
}

/** Counts shown on "Dados e backup" (what lives on this device). */
export function getLocalDataStats(db: SqlDatabasePort = getDb()): {
  logs: number;
  sessions: number;
  workouts: number;
  focusSessions: number;
} {
  const n = (sql: string) => Number(db.getFirstSync<{ cnt: number }>(sql)?.cnt ?? 0);
  return {
    logs: n('SELECT COUNT(*) AS cnt FROM hydration_logs;'),
    sessions: n('SELECT COUNT(*) AS cnt FROM workout_sessions;'),
    workouts: n('SELECT COUNT(*) AS cnt FROM workouts WHERE deleted_at IS NULL;'),
    focusSessions: n("SELECT COUNT(*) AS cnt FROM focus_sessions WHERE kind = 'FOCUS';"),
  };
}
