import { DatabaseSync } from 'node:sqlite';

jest.mock('@/shared/audio/audioEngine', () => ({ audioEngine: { playCue: async () => undefined } }));
jest.mock('@/features/schedule-hydration-reminders', () => ({
  syncNotificationChannels: async () => undefined,
  buildHydrationNotificationData: () => ({ kind: 'hydration_reminder', cups: [] }),
}));
jest.mock('@/app/bootstrap/hydrationSurfaces', () => ({
  refreshHydrationSurfaces: async () => ({ scheduledCount: 0, nextTriggerAt: null }),
}));
jest.mock('@/features/run-focus-session/alerts', () => ({
  scheduleFocusAlerts: jest.fn(async () => undefined),
  cancelFocusAlerts: jest.fn(async () => undefined),
}));
jest.mock('@/features/run-focus-session/liveStatus', () => ({
  updateFocusLiveStatus: jest.fn(),
  endFocusLiveStatus: jest.fn(),
}));
jest.mock('expo-audio', () => ({
  createAudioPlayer: () => ({ play: () => undefined, pause: () => undefined, seekTo: async () => undefined, volume: 1, loop: false }),
  setAudioModeAsync: async () => undefined,
}));
jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  digestStringAsync: async (_algo: string, data: string) =>
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('node:crypto').createHash('sha256').update(data, 'utf8').digest('hex'),
  getRandomBytes: (len: number) =>
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    new Uint8Array(require('node:crypto').randomBytes(len)),
}));

import { useFocusStore } from '@/app/store/useFocusStore';
import { useHydroTempoStore } from '@/app/store/useHydroTempoStore';
import {
  addCompanionCoins,
  computeFocusStreak,
  equipCompanionItem,
  getCompanion,
  getFocusDailyGoal,
  getFocusPeriodAnalytics,
  getFocusSettings,
  getFocusTask,
  purchaseCompanionItem,
  recordFocusSession,
  deleteFocusSession,
  setFocusDailyGoal,
  updateFocusSettings,
  upsertFocusTask,
  type FocusSession,
} from '@/entities/focus';
import {
  buildBackupJsonString,
  computePayloadSha256,
  validateAndRestoreBackupJson,
} from '@/features/backup-restore-data';
import { clearHistorySelective, performFactoryReset } from '@/features/backup-restore-data/local';
import {
  runMigrationsAndSeed,
  setDatabaseAdapterForTesting,
  type SqlBindParam,
  type SqlDatabasePort,
} from '@/shared/db/client';
import { CURRENT_DB_SCHEMA_VERSION } from '@/shared/db/schema';
import { KV_KEYS, kvStore } from '@/shared/lib/kvStore';
import { effectiveSuppressUntil, setFocusReminderSuppression } from '@/shared/lib/reminderSuppression';
import { foregroundPresentationFor, setFocusForeground } from '@/shared/notifications';

function memoryDb(): SqlDatabasePort {
  const raw = new DatabaseSync(':memory:');
  raw.exec('PRAGMA foreign_keys = ON;');
  return {
    execSync: (sql) => raw.exec(sql),
    runSync: (sql, params: SqlBindParam[] = []) => {
      const res = raw.prepare(sql).run(...params);
      return { changes: Number(res.changes), lastInsertRowId: Number(res.lastInsertRowid) };
    },
    getFirstSync: <T>(sql: string, params: SqlBindParam[] = []) => (raw.prepare(sql).get(...params) as T | undefined) ?? null,
    getAllSync: <T>(sql: string, params: SqlBindParam[] = []) => raw.prepare(sql).all(...params) as T[],
    withTransactionSync: <T>(fn: () => T): T => {
      raw.exec('BEGIN IMMEDIATE;');
      try {
        const r = fn();
        raw.exec('COMMIT;');
        return r;
      } catch (e) {
        raw.exec('ROLLBACK;');
        throw e;
      }
    },
  };
}

const MIN = 60_000;

function session(over: Partial<FocusSession> = {}): Omit<FocusSession, 'id'> {
  const startedAt = over.startedAt ?? '2026-11-20T12:00:00.000Z';
  return {
    taskId: null,
    taskTitleSnapshot: null,
    logicalDate: '2026-11-20',
    kind: 'FOCUS',
    startedAt,
    endedAt: new Date(new Date(startedAt).getTime() + 25 * MIN).toISOString(),
    timezoneOffsetMin: -180,
    plannedMs: 25 * MIN,
    actualMs: 25 * MIN,
    pausedMs: 0,
    status: 'COMPLETED',
    interruptions: 0,
    waterMlDuring: 0,
    source: 'TIMER',
    note: null,
    ...over,
  };
}

describe('Focus module — data layer', () => {
  let db: SqlDatabasePort;
  beforeEach(() => {
    db = memoryDb();
    setDatabaseAdapterForTesting(db);
    runMigrationsAndSeed(db, 'pt-BR');
  });
  afterEach(() => setDatabaseAdapterForTesting(null));

  it('migrates to v3 with empty focus tables and default settings', () => {
    expect(CURRENT_DB_SCHEMA_VERSION).toBe(3);
    const applied = db.getAllSync<{ version: number }>('SELECT version FROM __schema_migrations;').map((r) => r.version);
    expect(applied).toContain(3);
    expect(db.getFirstSync<{ n: number }>('SELECT COUNT(*) AS n FROM focus_sessions;')?.n).toBe(0);
    expect(getFocusSettings(db)).toMatchObject({ workMin: 25, shortBreakMin: 5, longBreakMin: 15, longBreakEvery: 4 });
  });

  it('clamps settings and keeps past days on the goal they had', () => {
    expect(updateFocusSettings({ workMin: 500, longBreakEvery: 1 }, db)).toMatchObject({ workMin: 120, longBreakEvery: 2 });
    setFocusDailyGoal(4, '2026-11-01', db);
    setFocusDailyGoal(6, '2026-11-20', db);
    expect(getFocusDailyGoal('2026-11-10', db)).toBe(4);
    expect(getFocusDailyGoal('2026-11-25', db)).toBe(6);
  });

  it('recounts a task from its sessions on record and delete', () => {
    const task = upsertFocusTask({ title: 'Estudar', colorHex: '#6366F1', estimatedPomodoros: 3 }, db);
    const a = recordFocusSession(session({ taskId: task.id, taskTitleSnapshot: task.title }), db);
    recordFocusSession(session({ taskId: task.id, status: 'ABANDONED', actualMs: 10 * MIN }), db);
    expect(getFocusTask(task.id, db)?.completedPomodoros).toBe(1);
    deleteFocusSession(a.id, db);
    expect(getFocusTask(task.id, db)?.completedPomodoros).toBe(0);
  });

  it('computes averages, completion, where it went wrong, tasks and streaks', () => {
    setFocusDailyGoal(2, '2026-11-01', db);
    const task = upsertFocusTask({ title: 'Relatório', colorHex: '#10B981', estimatedPomodoros: 4 }, db);
    // 2 days on goal (19 and 20), abandons at 15h local (18:xx UTC with -180).
    for (const day of ['2026-11-19', '2026-11-20']) {
      recordFocusSession(session({ logicalDate: day, startedAt: `${day}T12:00:00.000Z`, taskId: task.id, taskTitleSnapshot: task.title }), db);
      recordFocusSession(session({ logicalDate: day, startedAt: `${day}T13:00:00.000Z` }), db);
      recordFocusSession(session({ logicalDate: day, startedAt: `${day}T18:10:00.000Z`, status: 'ABANDONED', actualMs: 5 * MIN, interruptions: 1 }), db);
    }
    const a = getFocusPeriodAnalytics('7d', '2026-11-20', db);
    expect(a.completed).toBe(4);
    expect(a.abandoned).toBe(2);
    expect(a.completionRatePct).toBe(67);
    expect(a.interruptions).toBe(2);
    expect(a.worstHour).toBe(15);
    expect(a.bestHour).toBe(9);
    expect(a.avgDailyFocusMin).toBe(55);
    expect(a.goalDaysMet).toBe(2);
    expect(a.series).toHaveLength(7);
    expect(a.series[6]).toMatchObject({ dateKey: '2026-11-20', completed: 2, abandoned: 1, goalMet: true });
    expect(a.byTask.find((x) => x.taskId === task.id)).toMatchObject({ title: 'Relatório', completed: 2, estimated: 4 });
    expect(computeFocusStreak('2026-11-20', db)).toEqual({ current: 2, best: 2 });
    // Today without sessions yet does not break the streak.
    expect(computeFocusStreak('2026-11-21', db).current).toBe(2);
    expect(computeFocusStreak('2026-11-22', db).current).toBe(0);
  });

  it('buys, wears and refuses items by balance', () => {
    expect(purchaseCompanionItem('hat_cap', db)).toBe('insufficient');
    addCompanionCoins(10, db);
    expect(purchaseCompanionItem('hat_cap', db)).toBe('ok');
    expect(purchaseCompanionItem('hat_cap', db)).toBe('owned');
    expect(getCompanion(db)).toMatchObject({ coins: 6, lifetimeCoins: 10, equipped: { hat: 'hat_cap' }, owned: ['hat_cap'] });
    equipCompanionItem('hat', null, db);
    expect(getCompanion(db).equipped.hat).toBeUndefined();
    equipCompanionItem('face', 'face_glasses', db); // not owned
    expect(getCompanion(db).equipped.face).toBeUndefined();
  });

  it('backs up and restores focus data, and still restores backups made before it', async () => {
    const task = upsertFocusTask({ title: 'Ler', colorHex: '#F59E0B', estimatedPomodoros: 2 }, db);
    recordFocusSession(session({ taskId: task.id }), db);
    addCompanionCoins(3, db);
    const json = await buildBackupJsonString(db);

    const fresh = memoryDb();
    runMigrationsAndSeed(fresh, 'pt-BR');
    const res = await validateAndRestoreBackupJson(json, fresh);
    expect(res.ok).toBe(true);
    expect(fresh.getFirstSync<{ n: number }>('SELECT COUNT(*) AS n FROM focus_sessions;')?.n).toBe(1);
    expect(getCompanion(fresh).coins).toBe(3);

    // A backup from the version without the Focus module (no focus keys).
    const env = JSON.parse(json) as { payload: Record<string, unknown>; sha256: string; dbSchemaVersion: number };
    for (const k of Object.keys(env.payload)) if (k.startsWith('focus')) delete env.payload[k];
    env.dbSchemaVersion = 2;
    env.sha256 = await computePayloadSha256(JSON.stringify(env.payload));
    const old = await validateAndRestoreBackupJson(JSON.stringify(env), fresh);
    expect(old.ok).toBe(true);
    expect(fresh.getFirstSync<{ n: number }>('SELECT COUNT(*) AS n FROM focus_sessions;')?.n).toBe(0);
  });

  it('clears focus history with the history, and everything on factory reset', () => {
    const task = upsertFocusTask({ title: 'X', colorHex: '#000000', estimatedPomodoros: 1 }, db);
    recordFocusSession(session({ taskId: task.id }), db);
    clearHistorySelective(db);
    expect(getFocusTask(task.id, db)?.completedPomodoros).toBe(0);
    performFactoryReset('pt-BR', db);
    expect(getFocusTask(task.id, db)).toBeNull();
  });
});

describe('Focus module — notifications', () => {
  afterEach(() => {
    setFocusForeground(false);
    setFocusReminderSuppression(null);
  });

  it('never pops focus alerts over the app and quiets water banners while focusing', () => {
    expect(foregroundPresentationFor('fcs_end_0')).toEqual({ banner: false, list: false, sound: false });
    expect(foregroundPresentationFor('hid_slot_1').banner).toBe(true);
    setFocusForeground(true);
    expect(foregroundPresentationFor('hid_slot_1')).toEqual({ banner: false, list: true, sound: false });
  });

  it('keeps water reminders held back until the focus session ends', () => {
    const now = 1_000_000;
    expect(effectiveSuppressUntil(null, now)).toBeNull();
    setFocusReminderSuppression(now + 10 * MIN);
    expect(effectiveSuppressUntil(null, now)).toBe(now + 10 * MIN);
    expect(effectiveSuppressUntil(now + 30 * MIN, now)).toBe(now + 30 * MIN);
    expect(effectiveSuppressUntil(null, now + 11 * MIN)).toBeNull();
  });
});

describe('Focus module — store flow', () => {
  let db: SqlDatabasePort;
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date('2026-11-20T12:00:00.000Z') });
    db = memoryDb();
    setDatabaseAdapterForTesting(db);
    runMigrationsAndSeed(db, 'pt-BR');
    useHydroTempoStore.getState().refreshAll();
    // Each test starts with no saved cycle (the key-value store is in memory under Jest).
    kvStore.remove(KV_KEYS.ACTIVE_FOCUS_CHECKPOINT);
    useFocusStore.setState({ ready: false });
    useFocusStore.getState().init();
    useFocusStore.getState().resetCycle();
  });
  afterEach(() => {
    jest.useRealTimers();
    setDatabaseAdapterForTesting(null);
  });

  it('records a finished focus session, rewards it and starts the break on its own', () => {
    const focus = useFocusStore.getState();
    focus.saveSettings({ workMin: 25 });
    focus.start();
    expect(useFocusStore.getState().snapshot).toMatchObject({ state: 'RUNNING', phase: 'FOCUS' });
    jest.setSystemTime(Date.now() + 25 * MIN + 500);
    useFocusStore.getState().tick();
    const s = useFocusStore.getState();
    expect(s.snapshot).toMatchObject({ state: 'RUNNING', phase: 'SHORT_BREAK', completedInCycle: 1 });
    expect(s.today.completed).toBe(1);
    expect(s.companion.coins).toBe(1);
    expect(s.mood).toBe('happy');
  });

  it('stores an abandoned session (with the minutes focused) and skipped breaks', () => {
    useFocusStore.getState().start();
    jest.setSystemTime(Date.now() + 8 * MIN);
    useFocusStore.getState().stopEarly();
    const rows = db.getAllSync<{ status: string; actual_ms: number }>('SELECT status, actual_ms FROM focus_sessions;');
    expect(rows).toEqual([{ status: 'ABANDONED', actual_ms: 8 * MIN }]);
    expect(useFocusStore.getState().today).toMatchObject({ completed: 0, abandoned: 1 });
    expect(useFocusStore.getState().mood).toBe('sad');
  });

  it('pauses itself when a workout starts', () => {
    useFocusStore.getState().start();
    useHydroTempoStore.setState({ activePlan: {} as never });
    expect(useFocusStore.getState().snapshot.state).toBe('PAUSED');
    useHydroTempoStore.setState({ activePlan: null });
  });
});
