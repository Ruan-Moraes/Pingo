import { DatabaseSync } from 'node:sqlite';

const scheduled: { identifier?: string; content: { title?: string; body?: string }; trigger: unknown }[] = [];
const dismissed: string[] = [];

jest.mock('expo-notifications', () => ({
  DEFAULT_ACTION_IDENTIFIER: 'expo.modules.notifications.actions.DEFAULT',
  AndroidImportance: { HIGH: 4, LOW: 2 },
  AndroidNotificationVisibility: { PUBLIC: 1 },
  SchedulableTriggerInputTypes: { DATE: 'date', TIME_INTERVAL: 'timeInterval' },
  scheduleNotificationAsync: async (req: (typeof scheduled)[number]) => {
    scheduled.push(req);
    return req.identifier ?? 'x';
  },
  dismissNotificationAsync: async (id: string) => {
    dismissed.push(id);
  },
  getAllScheduledNotificationsAsync: async () => [],
  cancelScheduledNotificationAsync: async () => undefined,
  getPermissionsAsync: async () => ({ granted: true }),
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

import { getActiveContainers, getHydrationProgressForDate, upsertContainer } from '@/entities/hydration-log';
import { getUserProfile } from '@/entities/user-profile';
import { buildBackupJsonString, computePayloadSha256, validateAndRestoreBackupJson } from '@/features/backup-restore-data';
import {
  buildHydrationCategoryActions,
  buildHydrationNotificationData,
  handleNotificationResponse,
  notificationCupLabel,
  WATER_FEEDBACK_ID,
} from '@/features/schedule-hydration-reminders';
import {
  runMigrationsAndSeed,
  setDatabaseAdapterForTesting,
  type SqlBindParam,
  type SqlDatabasePort,
} from '@/shared/db/client';
import { i18n } from '@/shared/i18n';
import { getLogicalDateKey } from '@/shared/lib/logicalDate';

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

let tapDate = 1_764_000_000_000;
/** A button tap on a reminder carrying `data`; every call is a distinct delivery unless `date` is reused. */
function tap(actionIdentifier: string, data: Record<string, unknown>, date = ++tapDate, raw = false) {
  // `raw`: the payload of the Android background task, where the data is still a JSON string.
  const content = raw ? { dataString: JSON.stringify(data) } : { data };
  return {
    actionIdentifier,
    notification: {
      date,
      request: { identifier: 'hid_202611281200', content, trigger: null },
    },
  } as unknown as Parameters<typeof handleNotificationResponse>[0];
}

function today(): string {
  const p = getUserProfile();
  return getLogicalDateKey(new Date(), p.wakeTimeMin, p.sleepTimeMin, p.dayRolloverMode);
}

describe('Logging water from a reminder button', () => {
  beforeAll(async () => {
    await i18n.changeLanguage('pt-BR');
  });

  beforeEach(() => {
    const db = memoryDb();
    setDatabaseAdapterForTesting(db);
    runMigrationsAndSeed(db, 'pt-BR');
  });

  afterEach(() => {
    setDatabaseAdapterForTesting(null);
    scheduled.length = 0;
    dismissed.length = 0;
  });

  it('starts with the first two cups on reminders and never allows more than three', () => {
    const cups = getActiveContainers();
    expect(cups.filter((c) => c.showInNotifications).map((c) => c.sortOrder)).toEqual([0, 1]);

    const third = upsertContainer({ ...asInput(cups[3]!), showInNotifications: true });
    expect(third.showInNotifications).toBe(true);
    // A fourth one is refused; switching one off frees the place.
    expect(upsertContainer({ ...asInput(cups[4]!), showInNotifications: true }).showInNotifications).toBe(false);
    upsertContainer({ ...asInput(cups[0]!), showInNotifications: false });
    expect(upsertContainer({ ...asInput(cups[4]!), showInNotifications: true }).showInNotifications).toBe(true);
    expect(getActiveContainers().filter((c) => c.showInNotifications)).toHaveLength(3);
    // Saving without the field leaves it as it was.
    expect(upsertContainer(asInput(cups[4]!)).showInNotifications).toBe(true);
  });

  it('logs the tapped cup at once, with its name, and confirms with the day progress', async () => {
    const cups = getActiveContainers();
    const data = buildHydrationNotificationData([cups[0]!, cups[1]!, cups[3]!]);
    const before = getHydrationProgressForDate(today()).consumedEffectiveMl;

    await expect(handleNotificationResponse(tap('DRINK_CUP_3', data))).resolves.toEqual({ type: 'water_logged', ml: 500 });

    const progress = getHydrationProgressForDate(today());
    expect(progress.consumedEffectiveMl).toBe(before + 500);
    const log = progress.logs[0]!;
    expect(log).toMatchObject({ containerId: cups[3]!.id, containerNameSnapshot: 'Garrafa 500 ml', source: 'NOTIFICATION_ACTION' });

    expect(dismissed).toContain('hid_202611281200');
    const feedback = scheduled.find((n) => n.identifier === WATER_FEEDBACK_ID)!;
    expect(feedback.content.title).toBe('500 ml de água registrados');
    // The app's own volume format (liters from 1 000 ml), in the language the settings resolve to.
    expect(feedback.content.body).toMatch(/^500 ml de 2[.,]2 L \(23%\) · faltam 1[.,]7 L$/);
  });

  it('reads the cup from the Android background task payload too (data as a JSON string)', async () => {
    const cups = getActiveContainers();
    const data = buildHydrationNotificationData([cups[0]!, cups[1]!, cups[3]!]);
    await expect(handleNotificationResponse(tap('DRINK_CUP_1', data, ++tapDate, true))).resolves.toEqual({
      type: 'water_logged',
      ml: 200,
    });
    expect(getHydrationProgressForDate(today()).logs[0]).toMatchObject({ containerId: cups[0]!.id, volumeMl: 200 });
  });

  it('counts a repeated delivery of the same tap once', async () => {
    const data = buildHydrationNotificationData(getActiveContainers().slice(0, 2));
    const same = ++tapDate;
    await handleNotificationResponse(tap('DRINK_CUP_1', data, same));
    await expect(handleNotificationResponse(tap('DRINK_CUP_1', data, same))).resolves.toEqual({ type: 'ignored' });
    expect(getHydrationProgressForDate(today()).logs).toHaveLength(1);
  });

  it('says so when nothing could be saved, keeps the reminder and lets the button be tried again', async () => {
    const same = ++tapDate;
    // A button with no cup behind it (e.g. a payload that lost it): nothing is logged.
    await expect(handleNotificationResponse(tap('DRINK_CUP_3', { cups: [] }, same))).resolves.toEqual({ type: 'log_failed' });
    expect(getHydrationProgressForDate(today()).logs).toHaveLength(0);
    expect(dismissed).toHaveLength(0);
    expect(scheduled.at(-1)!.content.title).toBe('Não foi possível registrar a água');

    // The same tap is not marked as handled, so trying again goes through once the data is there.
    const data = buildHydrationNotificationData(getActiveContainers().slice(0, 3));
    await expect(handleNotificationResponse(tap('DRINK_CUP_3', data, same))).resolves.toMatchObject({ type: 'water_logged' });
  });

  it('still logs a cup that was deleted after the reminder was scheduled, and older two-button reminders', async () => {
    await expect(
      handleNotificationResponse(tap('DRINK_CUP_1', { cups: [{ id: 'gone', ml: 330, name: 'Lata' }] })),
    ).resolves.toEqual({ type: 'water_logged', ml: 330 });
    await expect(handleNotificationResponse(tap('DRINK_CUP_2', { cup1Ml: 250, cup2Ml: 600 }))).resolves.toEqual({
      type: 'water_logged',
      ml: 600,
    });
    const logs = getHydrationProgressForDate(today()).logs;
    expect(logs.map((l) => l.containerNameSnapshot)).toEqual(expect.arrayContaining(['Lata']));
  });

  it('keeps the old reminder buttons when restoring a backup made before the option existed', async () => {
    const json = await buildBackupJsonString();
    const envelope = JSON.parse(json);
    for (const row of envelope.payload.hydrationContainers) delete row.show_in_notifications;
    // Re-sign the edited payload as an older build would have.
    envelope.sha256 = await computePayloadSha256(JSON.stringify(envelope.payload));
    upsertContainer({ ...asInput(getActiveContainers()[3]!), showInNotifications: true });
    await expect(validateAndRestoreBackupJson(JSON.stringify(envelope))).resolves.toMatchObject({ ok: true });
    expect(getActiveContainers().filter((c) => c.showInNotifications).map((c) => c.sortOrder)).toEqual([0, 1]);
  });
});

describe('Reminder buttons', () => {
  const cup = (name: string, ml: number) => ({ name, capacityMl: ml, originalValue: ml, originalUnit: 'ml' as const });

  it('lead with the volume and keep the name short', () => {
    expect(notificationCupLabel(cup('Garrafa 500 ml', 500), 'ml', 'pt-BR')).toBe('+500 ml · Garrafa');
    expect(notificationCupLabel(cup('250 ml', 250), 'ml', 'pt-BR')).toBe('+250 ml');
    expect(notificationCupLabel(cup('Garrafinha da academia', 600), 'ml', 'pt-BR')).toBe('+600 ml · Garrafinha…');
  });

  it('drop Snooze on Android only when three cups fill its three buttons', () => {
    const three = [cup('Copo', 250), cup('Caneca', 350), cup('Garrafa', 500)];
    const ids = (os: string, n: number) => buildHydrationCategoryActions(three.slice(0, n), 'ml', 'pt-BR', os).map((a) => a.identifier);
    expect(ids('android', 3)).toEqual(['DRINK_CUP_1', 'DRINK_CUP_2', 'DRINK_CUP_3']);
    expect(ids('android', 2)).toEqual(['DRINK_CUP_1', 'DRINK_CUP_2', 'SNOOZE_30M']);
    expect(ids('ios', 3)).toEqual(['DRINK_CUP_1', 'DRINK_CUP_2', 'DRINK_CUP_3', 'SNOOZE_30M']);
    expect(ids('android', 0)).toEqual(['SNOOZE_30M']);
  });
});

function asInput(c: ReturnType<typeof getActiveContainers>[number]) {
  return { id: c.id, name: c.name, iconKey: c.iconKey, colorHex: c.colorHex, value: c.originalValue, unit: c.originalUnit };
}
