import { DatabaseSync } from 'node:sqlite';

jest.mock('@/shared/audio/audioEngine', () => ({ audioEngine: {} }));
jest.mock('@/features/schedule-hydration-reminders', () => ({}));
// Native audio is not available under Jest; the store only needs it to exist.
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
import { useHydroTempoStore } from '@/app/store/useHydroTempoStore';
import {
  computeStreaks,
  setWorkoutGoal,
} from '@/entities/goal';
import {
  addHydrationLog,
  getHydrationProgressForDate,
  setDailyHydrationGoal,
} from '@/entities/hydration-log';
import {
  deleteWorkoutSafe,
  getActiveWorkouts,
  upsertWorkout,
} from '@/entities/workout';
import {
  getSessionsForWorkout,
  recordWorkoutSession,
} from '@/entities/workout-session';
import {
  buildBackupJsonString,
  performFactoryReset,
  validateAndRestoreBackupJson,
} from '@/features/backup-restore-data';
import {
  runMigrationsAndSeed,
  setDatabaseAdapterForTesting,
  type SqlBindParam,
  type SqlDatabasePort,
} from '@/shared/db/client';

function createRealInMemorySqlitePort(): SqlDatabasePort {
  const raw = new DatabaseSync(':memory:');
  raw.exec('PRAGMA foreign_keys = ON;');

  return {
    execSync: (sql) => raw.exec(sql),
    runSync: (sql, params: SqlBindParam[] = []) => {
      const stmt = raw.prepare(sql);
      const res = stmt.run(...params);
      return {
        changes: Number(res.changes),
        lastInsertRowId: Number(res.lastInsertRowid),
      };
    },
    getFirstSync: <T>(sql: string, params: SqlBindParam[] = []) => {
      const stmt = raw.prepare(sql);
      return (stmt.get(...params) as T | undefined) ?? null;
    },
    getAllSync: <T>(sql: string, params: SqlBindParam[] = []) => {
      const stmt = raw.prepare(sql);
      return stmt.all(...params) as T[];
    },
    withTransactionSync: <T>(fn: () => T): T => {
      raw.exec('BEGIN IMMEDIATE;');
      try {
        const result = fn();
        raw.exec('COMMIT;');
        return result;
      } catch (err) {
        raw.exec('ROLLBACK;');
        throw err;
      }
    },
  };
}

describe('HydroTempo — Real SQLite Integration, Immutability & Backup Suite', () => {
  let db: SqlDatabasePort;

  beforeEach(() => {
    db = createRealInMemorySqlitePort();
    setDatabaseAdapterForTesting(db);
    runMigrationsAndSeed(db, 'pt-BR');
  });

  afterEach(() => {
    setDatabaseAdapterForTesting(null);
  });

  it('persists workout moves across favorites and between nonadjacent filtered rows', () => {
    const store = useHydroTempoStore.getState();
    store.refreshAll();
    const [favorite, between, last, ...rest] = useHydroTempoStore.getState().workouts;
    expect(favorite!.isFavorite).toBe(true);
    expect(last!.isFavorite).toBe(false);

    store.moveWorkout(last!.id, favorite!.id);
    const expectedOrder = [last, between, favorite, ...rest].map((workout) => workout!.id);
    expect(useHydroTempoStore.getState().workouts.map((workout) => workout.id)).toEqual(expectedOrder);
    expect(getActiveWorkouts(db).map((workout) => workout.id)).toEqual(expectedOrder);
    expect(getActiveWorkouts(db).find((workout) => workout.id === favorite!.id)?.isFavorite).toBe(true);
  });

  it('seeds offline templates and preserves historical hydration goals when goal changes (RN-020, CA-046)', () => {
    const initialWorkouts = getActiveWorkouts(db);
    expect(initialWorkouts.length).toBeGreaterThanOrEqual(3);

    // Day 1 (2026-11-10): Goal is 2000 ml, user drinks 2100 ml -> 105% MET
    setDailyHydrationGoal(
      { value: 2000, unit: 'ml', mode: 'MANUAL', effectiveDate: '2026-11-10' },
      db,
    );
    addHydrationLog(
      { logicalDate: '2026-11-10', value: 2100, unit: 'ml' },
      db,
    );
    const day1Before = getHydrationProgressForDate('2026-11-10', db);
    expect(day1Before.goalMet).toBe(true);
    expect(day1Before.percentage).toBe(105);

    // Day 2 (2026-11-25): User raises goal to 3000 ml -> Day 1 MUST stay 2000 ml (105% MET)!
    setDailyHydrationGoal(
      { value: 3000, unit: 'ml', mode: 'MANUAL', effectiveDate: '2026-11-25' },
      db,
    );
    const day1After = getHydrationProgressForDate('2026-11-10', db);
    expect(day1After.baseGoalMl).toBe(2000);
    expect(day1After.goalMet).toBe(true);
    expect(day1After.percentage).toBe(105);

    const day2 = getHydrationProgressForDate('2026-11-25', db);
    expect(day2.baseGoalMl).toBe(3000);
  });

  it('soft-deletes workouts with session history while preserving historical records (RN-021, CA-002)', () => {
    const custom = upsertWorkout(
      {
        name: 'Calistenia Força',
        category: 'CALISTHENICS',
        blocks: [
          {
            name: 'Pull & Push',
            blockMode: 'INTERVAL',
            prepDurationMs: 5000,
            workDurationMs: 30000,
            restDurationMs: 15000,
            setsCount: 4,
            cyclesCount: 2,
            cycleRestDurationMs: 30000,
            blockRestDurationMs: 0,
            exercises: [],
          },
        ],
      },
      db,
    );

    recordWorkoutSession(
      {
        workoutId: custom.id,
        isQuickTimer: false,
        quickTimerMode: null,
        workoutNameSnapshot: custom.name,
        categorySnapshot: custom.category,
        structureSnapshotJson: '[]',
        logicalDate: '2026-11-20',
        startedAt: '2026-11-20T10:00:00.000Z',
        endedAt: '2026-11-20T10:20:00.000Z',
        timezoneOffsetMin: -180,
        plannedDurationMs: 1_200_000,
        effectiveActiveMs: 1_200_000,
        totalPausedMs: 0,
        completedBlocks: 1,
        totalBlocks: 1,
        completedSets: 8,
        totalSets: 8,
        status: 'COMPLETED',
      },
      db,
    );

    deleteWorkoutSafe(custom.id, db);

    // Removed from active list, but session history stays intact!
    expect(getActiveWorkouts(db).some((w) => w.id === custom.id)).toBe(false);
    const sessions = getSessionsForWorkout(custom.id, db);
    expect(sessions).toHaveLength(1);
    expect(sessions[0]?.workoutNameSnapshot).toBe('Calistenia Força');
  });

  it('protects workout streaks across Scheduled Rest Days (RN-022, CA-054)', () => {
    // Configure Sunday (bit 0 -> mask 1) as scheduled rest day
    setWorkoutGoal(
      {
        goalType: 'DAILY_SESSIONS',
        targetValue: 1,
        completionCriteria: 'PCT_80',
        minValidMinutes: 15,
        restDaysMask: 1, // Sunday = Rest
        effectiveDate: '2026-11-20',
      },
      db,
    );

    // Saturday 2026-11-21: Workout completed
    recordWorkoutSession(
      {
        workoutId: null,
        isQuickTimer: true,
        quickTimerMode: 'TABATA',
        workoutNameSnapshot: 'Tabata',
        categorySnapshot: 'TABATA',
        structureSnapshotJson: '[]',
        logicalDate: '2026-11-21',
        startedAt: '2026-11-21T10:00:00.000Z',
        endedAt: '2026-11-21T10:04:00.000Z',
        timezoneOffsetMin: -180,
        plannedDurationMs: 240_000,
        effectiveActiveMs: 240_000,
        totalPausedMs: 0,
        completedBlocks: 1,
        totalBlocks: 1,
        completedSets: 8,
        totalSets: 8,
        status: 'COMPLETED',
      },
      db,
    );

    // Sunday 2026-11-22: Rest Day (no workout!)
    // Monday 2026-11-23: Workout completed -> streak should be 2 (not reset to 1!)
    recordWorkoutSession(
      {
        workoutId: null,
        isQuickTimer: true,
        quickTimerMode: 'TABATA',
        workoutNameSnapshot: 'Tabata',
        categorySnapshot: 'TABATA',
        structureSnapshotJson: '[]',
        logicalDate: '2026-11-23',
        startedAt: '2026-11-23T10:00:00.000Z',
        endedAt: '2026-11-23T10:04:00.000Z',
        timezoneOffsetMin: -180,
        plannedDurationMs: 240_000,
        effectiveActiveMs: 240_000,
        totalPausedMs: 0,
        completedBlocks: 1,
        totalBlocks: 1,
        completedSets: 8,
        totalSets: 8,
        status: 'COMPLETED',
      },
      db,
    );

    const streaks = computeStreaks('2026-11-23', db);
    expect(streaks.workoutCurrentStreak).toBe(2);
    expect(streaks.workoutBestStreak).toBe(2);
  });

  it('exports SHA-256 verified backup, rejects tampered payload, and restores atomically (CA-040, CA-051)', async () => {
    addHydrationLog({ logicalDate: '2026-11-25', value: 750, unit: 'ml' }, db);
    const backupJson = await buildBackupJsonString(db);

    // Tamper with payload without updating sha256 -> MUST reject with CHECKSUM_MISMATCH!
    const tampered = backupJson.replace('750', '999');
    const tamperedRes = await validateAndRestoreBackupJson(tampered, db);
    expect(tamperedRes).toEqual({ ok: false, reason: 'CHECKSUM_MISMATCH' });

    // Perform factory reset -> logs wiped
    performFactoryReset('pt-BR', db);
    expect(getHydrationProgressForDate('2026-11-25', db).consumedEffectiveMl).toBe(0);

    // Restore valid SHA-256 backup -> 750 ml restored!
    const restoreRes = await validateAndRestoreBackupJson(backupJson, db);
    expect(restoreRes.ok).toBe(true);
    expect(getHydrationProgressForDate('2026-11-25', db).consumedEffectiveMl).toBe(750);
  });
});

describe('Daily summary sync on reads (PERF-008)', () => {
  let db: SqlDatabasePort;
  let summaryWrites = 0;

  beforeEach(() => {
    const real = createRealInMemorySqlitePort();
    summaryWrites = 0;
    db = {
      ...real,
      runSync: (sql, params) => {
        const res = real.runSync(sql, params);
        if (/UPDATE daily_summaries\s+SET hydration_consumed_ml/.test(sql) && res.changes > 0) summaryWrites += 1;
        return res;
      },
    };
    setDatabaseAdapterForTesting(db);
    runMigrationsAndSeed(db, 'pt-BR');
  });

  afterEach(() => {
    setDatabaseAdapterForTesting(null);
  });

  it('writes the summary row only when the day really changed', () => {
    addHydrationLog({ logicalDate: '2026-11-27', value: 300, unit: 'ml', source: 'APP_QUICK' }, db);
    const afterLog = summaryWrites;
    expect(afterLog).toBeGreaterThan(0);

    const first = getHydrationProgressForDate('2026-11-27', db);
    const second = getHydrationProgressForDate('2026-11-27', db);
    expect(summaryWrites).toBe(afterLog); // reading twice wrote nothing
    expect(second.consumedEffectiveMl).toBe(first.consumedEffectiveMl);
    expect(first.consumedEffectiveMl).toBe(300);

    addHydrationLog({ logicalDate: '2026-11-27', value: 200, unit: 'ml', source: 'APP_QUICK' }, db);
    expect(summaryWrites).toBe(afterLog + 1);
    expect(getHydrationProgressForDate('2026-11-27', db).consumedEffectiveMl).toBe(500);
  });
});
