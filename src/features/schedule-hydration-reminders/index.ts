import * as Notifications from 'expo-notifications';
import { getAppSettings, type AppSettings } from '@/entities/app-settings';
import {
  addHydrationLog,
  getActiveContainers,
  getHydrationProgressForDate,
  type DailyHydrationProgress,
  type HydrationContainer,
} from '@/entities/hydration-log';
import { getUserProfile, type UserProfile } from '@/entities/user-profile';
import { i18n, resolveEffectiveLocale } from '@/shared/i18n';
import {
  getAwakeDurationMinutes,
  getLogicalDateKey,
  isMinuteWithinWindow,
  parseTimeHmToMinutes,
} from '@/shared/lib/logicalDate';
import { KV_KEYS, kvStore } from '@/shared/lib/kvStore';
import { formatVolume } from '@/shared/lib/units';
import {
  androidChannel,
  CHANNEL_HYDRATION,
  claimNotificationResponse,
  ensureNotificationChannels,
  HYDRATION_CATEGORY_ID,
  HYDRATION_ID_PREFIX,
  installNotificationHandler,
  notificationResponseKey,
  WORKOUT_ID_PREFIX,
  type NotificationKind,
} from '@/shared/notifications';

export const MAX_HYDRATION_NOTIFICATION_SLOTS = 48; // Leaves 16 slots for active workout (`48 + 16 = 64` iOS limit)
export const MAX_WORKOUT_NOTIFICATION_SLOTS = 16;
export { HYDRATION_CATEGORY_ID };

export interface ReminderPlannerInput {
  now: Date;
  profile: Pick<UserProfile, 'wakeTimeMin' | 'sleepTimeMin' | 'dayRolloverMode'>;
  settings: Pick<
    AppSettings,
    | 'remindersEnabled'
    | 'remindersPausedUntil'
    | 'reminderStrategy'
    | 'reminderIntervalMin'
    | 'reminderCustomTimes'
    | 'reminderActiveDaysMask'
    | 'quietHours'
    | 'stopWhenGoalMet'
  >;
  todayRemainingMl: number;
  todayGoalMet: boolean;
  defaultCupMl: number;
  suppressUntilEpochMs?: number | null;
}

/**
 * Pure, deterministic Rolling-Window Planner (`RN-015`, `RN-016`, `RN-017`, `RN-018`).
 * Guarantees output length `<= 48` timestamps strictly in the future!
 */
export function computeHydrationReminderTimestamps(
  input: ReminderPlannerInput,
): Date[] {
  if (!input.settings.remindersEnabled) return [];

  const nowMs = input.now.getTime();
  const pausedUntilMs = input.settings.remindersPausedUntil
    ? new Date(input.settings.remindersPausedUntil).getTime()
    : 0;
  const effectiveEarliestMs = Math.max(
    nowMs + 60_000,
    Number.isFinite(pausedUntilMs) ? pausedUntilMs : 0,
    input.suppressUntilEpochMs ?? 0,
  );

  const todayLogical = getLogicalDateKey(
    input.now,
    input.profile.wakeTimeMin,
    input.profile.sleepTimeMin,
    input.profile.dayRolloverMode,
  );

  const wakeStartMin = (input.profile.wakeTimeMin + 25) % 1440;
  const sleepStopMin = (input.profile.sleepTimeMin - 30 + 1440) % 1440;
  const awakeSpanMin = Math.max(120, getAwakeDurationMinutes(wakeStartMin, sleepStopMin));

  // Adaptive spacing for today vs upcoming days
  let adaptiveIntervalTodayMin = Math.max(45, input.settings.reminderIntervalMin || 90);
  if (input.settings.reminderStrategy === 'ADAPTIVE' && input.todayRemainingMl > 0) {
    const cup = Math.max(150, input.defaultCupMl || 250);
    const portionsLeft = Math.max(1, Math.ceil(input.todayRemainingMl / cup));
    // Estimate remaining awake minutes today
    const nowMin = input.now.getHours() * 60 + input.now.getMinutes();
    const minUntilSleep = ((sleepStopMin - nowMin + 1440) % 1440) || 60;
    adaptiveIntervalTodayMin = Math.max(
      45,
      Math.min(180, Math.floor(minUntilSleep / portionsLeft)),
    );
  }

  const fixedStepMin = Math.max(30, Math.min(360, input.settings.reminderIntervalMin || 90));
  const customMinutes = input.settings.reminderCustomTimes
    .map(parseTimeHmToMinutes)
    .sort((a, b) => a - b);

  const scheduled: Date[] = [];

  // Scan minute-resolution candidates day-by-day over up to 7 days until reaching 48 slots
  for (let dayOffset = 0; dayOffset < 7 && scheduled.length < MAX_HYDRATION_NOTIFICATION_SLOTS; dayOffset++) {
    const dayBase = new Date(
      input.now.getFullYear(),
      input.now.getMonth(),
      input.now.getDate() + dayOffset,
      0,
      0,
      0,
      0,
    );

    const candidateMinutesOfDay: number[] = [];

    if (input.settings.reminderStrategy === 'CUSTOM_TIMES' && customMinutes.length > 0) {
      candidateMinutesOfDay.push(...customMinutes);
    } else {
      const interval =
        dayOffset === 0 && input.settings.reminderStrategy === 'ADAPTIVE'
          ? adaptiveIntervalTodayMin
          : input.settings.reminderStrategy === 'ADAPTIVE'
            ? Math.max(60, Math.min(150, Math.floor(awakeSpanMin / 8)))
            : fixedStepMin;

      // Generate timeline across the awake window starting at wakeStartMin
      let elapsedAwake = 0;
      while (elapsedAwake < awakeSpanMin) {
        candidateMinutesOfDay.push((wakeStartMin + elapsedAwake) % 1440);
        elapsedAwake += interval;
      }
    }

    // Sort chronologically within the calendar date `00:00 -> 23:59`
    const uniqueSorted = Array.from(new Set(candidateMinutesOfDay)).sort((a, b) => a - b);

    for (const minOfDay of uniqueSorted) {
      if (scheduled.length >= MAX_HYDRATION_NOTIFICATION_SLOTS) break;

      const candidate = new Date(
        dayBase.getFullYear(),
        dayBase.getMonth(),
        dayBase.getDate(),
        Math.floor(minOfDay / 60),
        minOfDay % 60,
        0,
        0,
      );

      if (candidate.getTime() < effectiveEarliestMs) continue;

      // Check active day of week bitmask
      const weekday = candidate.getDay();
      if ((input.settings.reminderActiveDaysMask & (1 << weekday)) === 0) continue;

      // Check awake window (unless user explicitly chose CUSTOM_TIMES)
      if (
        input.settings.reminderStrategy !== 'CUSTOM_TIMES' &&
        !isMinuteWithinWindow(minOfDay, wakeStartMin, sleepStopMin)
      ) {
        continue;
      }

      // Check Quiet Hours ranges
      const inQuietHours = input.settings.quietHours.some((qh) =>
        isMinuteWithinWindow(
          minOfDay,
          parseTimeHmToMinutes(qh.startHm),
          parseTimeHmToMinutes(qh.endHm),
        ),
      );
      if (inQuietHours) continue;

      // Check `stopWhenGoalMet` for today's logical date (`RN-017`)
      const candLogicalDate = getLogicalDateKey(
        candidate,
        input.profile.wakeTimeMin,
        input.profile.sleepTimeMin,
        input.profile.dayRolloverMode,
      );
      if (
        input.settings.stopWhenGoalMet &&
        input.todayGoalMet &&
        candLogicalDate === todayLogical
      ) {
        continue;
      }

      scheduled.push(candidate);
    }
  }

  return scheduled.slice(0, MAX_HYDRATION_NOTIFICATION_SLOTS);
}

// ============================================================================
// Native OS Scheduling & Interactive Notification Handlers
// ============================================================================

export type NotificationResponseOutcome =
  | { type: 'water_logged'; ml: number }
  | { type: 'snoozed' }
  | { type: 'open'; kind: NotificationKind }
  | { type: 'ignored' };

type HydrationNotificationData = {
  kind?: NotificationKind;
  cup1Ml?: number;
  cup2Ml?: number;
  cup1Id?: string | null;
  cup2Id?: string | null;
};

/** Translated Android channel names; re-run after a language change to rename them. */
export function syncNotificationChannels(): Promise<void> {
  return ensureNotificationChannels({
    hydration: i18n.t('notifications.channels.hydration'),
    workoutAlerts: i18n.t('notifications.channels.workoutAlerts'),
    workoutOngoing: i18n.t('notifications.channels.workoutOngoing'),
  });
}

/**
 * Applies one notification response. Shared by the live listener, the Android background task and the
 * cold-start check, and de-duplicated so a tap never logs water twice (`RF-HID-011`).
 */
export async function handleNotificationResponse(
  response: Notifications.NotificationResponse,
): Promise<NotificationResponseOutcome> {
  if (!claimNotificationResponse(notificationResponseKey(response))) return { type: 'ignored' };

  const actionId = response.actionIdentifier;
  const requestId = response.notification.request.identifier;
  const data = (response.notification.request.content.data ?? {}) as HydrationNotificationData;

  if (actionId === 'DRINK_CUP_1' || actionId === 'DRINK_CUP_2') {
    const profile = getUserProfile();
    const logicalDate = getLogicalDateKey(
      new Date(),
      profile.wakeTimeMin,
      profile.sleepTimeMin,
      profile.dayRolloverMode,
    );
    const first = actionId === 'DRINK_CUP_1';
    const ml = first ? Number(data.cup1Ml ?? 250) : Number(data.cup2Ml ?? 500);
    addHydrationLog({
      logicalDate,
      value: ml,
      unit: 'ml',
      containerId: (first ? data.cup1Id : data.cup2Id) ?? null,
      source: 'NOTIFICATION_ACTION',
    });
    await safeDismiss(requestId);
    return { type: 'water_logged', ml };
  }

  if (actionId === 'SNOOZE_30M') {
    await safeDismiss(requestId);
    await scheduleSingleSnoozeNotification(30);
    return { type: 'snoozed' };
  }

  if (actionId === Notifications.DEFAULT_ACTION_IDENTIFIER) {
    const kind: NotificationKind = requestId.startsWith(WORKOUT_ID_PREFIX) || data.kind === 'workout'
      ? 'workout'
      : 'hydration_reminder';
    return { type: 'open', kind };
  }

  return { type: 'ignored' };
}

async function safeDismiss(identifier: string): Promise<void> {
  try {
    await Notifications.dismissNotificationAsync(identifier);
  } catch {
    // Already gone
  }
}

let listenerSubscription: { remove(): void } | null = null;

/**
 * Installs the foreground handler, the Android channels and the live response listener. Idempotent.
 * `onOutcome` lets the app layer refresh state, the widget and navigation.
 */
export function initializeNotificationRuntime(
  onOutcome?: (outcome: NotificationResponseOutcome) => void,
): void {
  if (listenerSubscription) return;
  try {
    installNotificationHandler();
    void syncNotificationChannels();
    listenerSubscription = Notifications.addNotificationResponseReceivedListener((response) => {
      void handleNotificationResponse(response).then((outcome) => onOutcome?.(outcome));
    });
  } catch {
    // Safe no-op in Jest
  }
}

/** A tap that launched the app from scratch never reaches the listener; pick it up once here. */
export async function consumeColdStartNotificationResponse(): Promise<NotificationResponseOutcome> {
  try {
    const response = await Notifications.getLastNotificationResponseAsync();
    if (!response) return { type: 'ignored' };
    const outcome = await handleNotificationResponse(response);
    await Notifications.clearLastNotificationResponseAsync();
    return outcome;
  } catch {
    return { type: 'ignored' };
  }
}

/** Builds the interactive payload carried by every water reminder (the two quick-log cups). */
export function buildHydrationNotificationData(
  containers: Pick<HydrationContainer, 'id' | 'capacityMl'>[],
): Required<HydrationNotificationData> {
  return {
    kind: 'hydration_reminder',
    cup1Id: containers[0]?.id ?? null,
    cup1Ml: containers[0]?.capacityMl ?? 250,
    cup2Id: containers[1]?.id ?? null,
    cup2Ml: containers[1]?.capacityMl ?? 500,
  };
}

const HYDRATION_BODY_KEYS = [
  'hydration.reminders.notificationBody',
  'hydration.reminders.notificationBodyAlt1',
  'hydration.reminders.notificationBodyAlt2',
] as const;

/** Rotates a few short bodies so consecutive reminders don't read as copies of each other. */
export function hydrationReminderBody(slotIndex: number, remaining: string, customMessage?: string | null): string {
  const custom = customMessage?.trim();
  if (custom) return custom;
  const key = HYDRATION_BODY_KEYS[slotIndex % HYDRATION_BODY_KEYS.length]!;
  return i18n.t(key, { remaining });
}

export async function registerInteractiveHydrationCategory(
  containers: HydrationContainer[],
  volumeUnit: AppSettings['volumeUnit'],
  locale: string,
): Promise<void> {
  try {
    const cup1 = containers[0];
    const cup2 = containers[1];
    const label1 = cup1
      ? `+${formatVolume(cup1.capacityMl, volumeUnit, locale, cup1.originalValue, cup1.originalUnit)}`
      : '+250 ml';
    const label2 = cup2
      ? `+${formatVolume(cup2.capacityMl, volumeUnit, locale, cup2.originalValue, cup2.originalUnit)}`
      : '+500 ml';

    await Notifications.setNotificationCategoryAsync(HYDRATION_CATEGORY_ID, [
      {
        identifier: 'DRINK_CUP_1',
        buttonTitle: label1,
        options: { opensAppToForeground: false },
      },
      {
        identifier: 'DRINK_CUP_2',
        buttonTitle: label2,
        options: { opensAppToForeground: false },
      },
      {
        identifier: 'SNOOZE_30M',
        buttonTitle: i18n.t('hydration.reminders.actionSnooze'),
        options: { opensAppToForeground: false },
      },
    ]);
  } catch {
    // Safe fallback
  }
}

export async function getNotificationPermissionStatus(): Promise<'granted' | 'denied' | 'undetermined'> {
  try {
    const res = await Notifications.getPermissionsAsync();
    if (res.granted) return 'granted';
    return res.canAskAgain ? 'undetermined' : 'denied';
  } catch {
    return 'undetermined';
  }
}

export async function requestNotificationPermission(): Promise<boolean> {
  try {
    const res = await Notifications.requestPermissionsAsync();
    return Boolean(res.granted);
  } catch {
    return false;
  }
}

export interface HydrationReconcileResult {
  scheduledCount: number;
  nextTriggerAt: Date | null;
  /** Every planned reminder, sorted (also used for the iOS widget timeline). */
  upcoming: Date[];
}

export interface PlannedHydrationReminder {
  identifier: string;
  date: Date;
  content: Notifications.NotificationContentInput;
}

/** Stable id from the reminder's local date and minute, so a reminder keeps its id when earlier ones pass. */
export function hydrationReminderId(date: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${HYDRATION_ID_PREFIX}${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}${p(date.getHours())}${p(date.getMinutes())}`;
}

/** Position of each date within its own calendar day (0, 1, 2…), used to rotate the body text. */
export function ordinalWithinDay(dates: Date[]): number[] {
  const counters = new Map<string, number>();
  return dates.map((d) => {
    const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    const n = counters.get(key) ?? 0;
    counters.set(key, n + 1);
    return n;
  });
}

function reminderSignature(r: PlannedHydrationReminder): string {
  return JSON.stringify([r.date.getTime(), r.content]);
}

/**
 * Brings the OS-scheduled `hid_*` notifications in line with `planned`, touching only what changed (`RN-016`).
 * A reminder is kept when the OS still has it and its date/content signature is the one last scheduled;
 * every other `hid_*` (stale slots, a pending snooze, the test preview) is cancelled, as before.
 * Workout `trn_*` notifications are never touched.
 */
export async function applyHydrationPlan(
  planned: PlannedHydrationReminder[],
): Promise<{ cancelled: number; scheduled: number }> {
  const existing = await Notifications.getAllScheduledNotificationsAsync();
  const existingIds = new Set(
    existing.map((n) => n.identifier).filter((id) => id.startsWith(HYDRATION_ID_PREFIX)),
  );
  const previous = kvStore.getJson<Record<string, string>>(KV_KEYS.HYDRATION_SCHEDULE) ?? {};
  const wanted = new Map(planned.map((r) => [r.identifier, reminderSignature(r)]));

  const toCancel = [...existingIds].filter((id) => !wanted.has(id) || previous[id] !== wanted.get(id));
  const toSchedule = planned.filter(
    (r) => !existingIds.has(r.identifier) || previous[r.identifier] !== wanted.get(r.identifier),
  );

  await Promise.all(toCancel.map((id) => Notifications.cancelScheduledNotificationAsync(id)));
  for (const r of toSchedule) {
    await Notifications.scheduleNotificationAsync({
      identifier: r.identifier,
      content: r.content,
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: r.date,
        ...androidChannel(CHANNEL_HYDRATION),
      },
    });
  }
  kvStore.setJson(KV_KEYS.HYDRATION_SCHEDULE, Object.fromEntries(wanted));
  return { cancelled: toCancel.length, scheduled: toSchedule.length };
}

/** Last category labels registered in this process; the OS keeps the category across launches. */
let registeredCategoryKey: string | null = null;

let reconcileInFlight: Promise<HydrationReconcileResult> | null = null;
let reconcileQueued: Promise<HydrationReconcileResult> | null = null;
let queuedReconcileOptions: ReconcileOptions | null = null;

type ReconcileOptions = {
  profile: UserProfile;
  settings: AppSettings;
  locale: string;
  suppressUntilEpochMs?: number | null;
  /** Today's progress and cups already read by the caller; ignored if it is for another logical day. */
  today?: {
    logicalDate: string;
    progress: Pick<DailyHydrationProgress, 'remainingMl' | 'goalMet' | 'totalGoalMl'>;
    containers: HydrationContainer[];
  };
};

/**
 * Reconciles OS-scheduled hydration reminders (`hid_*`), strictly preserving `trn_*` slots (`RN-016`).
 * Returns the next upcoming scheduled Date (if any) and total scheduled count.
 *
 * Calls are serialized: one runs at a time, and calls made meanwhile collapse into one more run with the
 * latest options (foreground + water log + bootstrap used to interleave their cancel/schedule calls).
 */
export function reconcileHydrationNotifications(options: ReconcileOptions): Promise<HydrationReconcileResult> {
  if (!reconcileInFlight) {
    reconcileInFlight = reconcileOnce(options).finally(() => {
      reconcileInFlight = null;
    });
    return reconcileInFlight;
  }
  // Already running: every caller from now until it ends shares a single follow-up run (latest options).
  queuedReconcileOptions = options;
  if (!reconcileQueued) {
    reconcileQueued = reconcileInFlight
      .catch(() => undefined)
      .then(() => {
        const next = queuedReconcileOptions ?? options;
        reconcileQueued = null;
        queuedReconcileOptions = null;
        return reconcileHydrationNotifications(next);
      });
  }
  return reconcileQueued;
}

async function reconcileOnce(options: ReconcileOptions): Promise<HydrationReconcileResult> {
  const { profile, settings, locale } = options;
  const now = new Date();
  const todayKey = getLogicalDateKey(
    now,
    profile.wakeTimeMin,
    profile.sleepTimeMin,
    profile.dayRolloverMode,
  );
  const known = options.today?.logicalDate === todayKey ? options.today : undefined;
  const progress = known?.progress ?? getHydrationProgressForDate(todayKey);
  const containers = known?.containers ?? getActiveContainers();

  const dates = computeHydrationReminderTimestamps({
    now,
    profile,
    settings,
    todayRemainingMl: progress.remainingMl,
    todayGoalMet: progress.goalMet,
    defaultCupMl: containers[0]?.capacityMl ?? 250,
    suppressUntilEpochMs: options.suppressUntilEpochMs,
  });

  try {
    const perm = await getNotificationPermissionStatus();
    if (perm !== 'granted') {
      return { scheduledCount: 0, nextTriggerAt: dates[0] ?? null, upcoming: dates };
    }

    // The button labels only change with the first two cups, the unit or the language.
    const categoryKey = JSON.stringify([
      containers.slice(0, 2).map((c) => [c.capacityMl, c.originalValue, c.originalUnit]),
      settings.volumeUnit,
      locale,
      i18n.language,
    ]);
    if (categoryKey !== registeredCategoryKey) {
      await registerInteractiveHydrationCategory(containers, settings.volumeUnit, locale);
      registeredCategoryKey = categoryKey;
    }

    const remainingFormatted = formatVolume(
      progress.remainingMl > 0 ? progress.remainingMl : progress.totalGoalMl,
      settings.volumeUnit,
      locale,
    );
    const title = i18n.t('hydration.reminders.notificationTitle');
    const data = buildHydrationNotificationData(containers);
    const ordinals = ordinalWithinDay(dates);

    // Only `hid_*` notifications are touched, so active workout `trn_*` notifications stay intact.
    await applyHydrationPlan(
      dates.map((date, i) => ({
        identifier: hydrationReminderId(date),
        date,
        content: {
          title,
          body: hydrationReminderBody(ordinals[i]!, remainingFormatted, settings.reminderCustomMessage),
          sound: settings.reminderSoundId === 'mute' ? false : 'default',
          categoryIdentifier: HYDRATION_CATEGORY_ID,
          data,
        },
      })),
    );

    return { scheduledCount: dates.length, nextTriggerAt: dates[0] ?? null, upcoming: dates };
  } catch {
    return { scheduledCount: dates.length, nextTriggerAt: dates[0] ?? null, upcoming: dates };
  }
}

/** Cancels every pending OS notification whose identifier starts with `prefix`. */
export async function cancelScheduledWithPrefix(prefix: string): Promise<void> {
  try {
    const existing = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      existing
        .filter((n) => n.identifier.startsWith(prefix))
        .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
    );
  } catch {
    // Ignore
  }
}

/**
 * "Adiar 30m". Reads the current day straight from SQLite because it can run from the background
 * task, where the store is not loaded. Carries the same cups as a regular reminder so its buttons work.
 */
export async function scheduleSingleSnoozeNotification(minutes = 30): Promise<void> {
  try {
    const profile = getUserProfile();
    const settings = getAppSettings();
    const locale = resolveEffectiveLocale(settings.localeMode);
    const todayKey = getLogicalDateKey(
      new Date(),
      profile.wakeTimeMin,
      profile.sleepTimeMin,
      profile.dayRolloverMode,
    );
    const progress = getHydrationProgressForDate(todayKey);
    const containers = getActiveContainers();
    const remaining = formatVolume(
      progress.remainingMl > 0 ? progress.remainingMl : progress.totalGoalMl,
      settings.volumeUnit,
      locale,
    );
    await Notifications.scheduleNotificationAsync({
      identifier: `${HYDRATION_ID_PREFIX}snooze`,
      content: {
        title: i18n.t('hydration.reminders.notificationTitle'),
        body: hydrationReminderBody(0, remaining, settings.reminderCustomMessage),
        sound: settings.reminderSoundId === 'mute' ? false : 'default',
        categoryIdentifier: HYDRATION_CATEGORY_ID,
        data: buildHydrationNotificationData(containers),
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(Date.now() + minutes * 60_000),
        ...androidChannel(CHANNEL_HYDRATION),
      },
    });
  } catch {
    // Ignore
  }
}

export async function sendTestHydrationNotification(
  containers: HydrationContainer[],
  volumeUnit: AppSettings['volumeUnit'],
  locale: string,
): Promise<boolean> {
  try {
    const granted = await requestNotificationPermission();
    if (!granted) return false;
    await registerInteractiveHydrationCategory(containers, volumeUnit, locale);
    await Notifications.scheduleNotificationAsync({
      identifier: `${HYDRATION_ID_PREFIX}test_preview`,
      content: {
        title: i18n.t('hydration.reminders.notificationTitle'),
        body: hydrationReminderBody(0, formatVolume(500, volumeUnit, locale)),
        categoryIdentifier: HYDRATION_CATEGORY_ID,
        data: buildHydrationNotificationData(containers),
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: 2,
        ...androidChannel(CHANNEL_HYDRATION),
      },
    });
    return true;
  } catch {
    return false;
  }
}
