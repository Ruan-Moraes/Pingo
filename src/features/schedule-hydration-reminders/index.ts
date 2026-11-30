import * as Notifications from 'expo-notifications';
import { getAppSettings, type AppSettings } from '@/entities/app-settings';
import { Platform } from 'react-native';
import {
  addHydrationLog,
  getActiveContainers,
  getHydrationProgressForDate,
  MAX_NOTIFICATION_CONTAINERS,
  pickNotificationContainers,
  type DailyHydrationProgress,
  type HydrationContainer,
} from '@/entities/hydration-log';
import { getUserProfile, type UserProfile } from '@/entities/user-profile';
import { i18n, resolveEffectiveLocale } from '@/shared/i18n';
import {
  getAwakeDurationMinutes,
  getDrinkingWindowEndMinute,
  getLogicalDateKey,
  isInBedtimeCutoff,
  isMinuteWithinWindow,
  parseTimeHmToMinutes,
} from '@/shared/lib/logicalDate';
import { formatDate } from '@/shared/lib/dateFormat';
import { KV_KEYS, kvStore } from '@/shared/lib/kvStore';
import { formatVolume, formatVolumeSmart } from '@/shared/lib/units';
import {
  androidChannel,
  CHANNEL_HYDRATION,
  CHANNEL_HYDRATION_FEEDBACK,
  claimNotificationResponse,
  ensureNotificationChannels,
  FEEDBACK_ID_PREFIX,
  FOCUS_ID_PREFIX,
  HYDRATION_CATEGORY_ID,
  HYDRATION_ID_PREFIX,
  installNotificationHandler,
  notificationContentData,
  notificationResponseKey,
  releaseNotificationResponse,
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
  > &
    Partial<Pick<AppSettings, 'bedtimeCutoffMin'>>;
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

  const { wakeTimeMin, sleepTimeMin } = input.profile;
  const cutoffMin = input.settings.bedtimeCutoffMin ?? 0;
  const wakeStartMin = (wakeTimeMin + 25) % 1440;
  // With a bedtime cutoff the last reminder lands ~20 min before it, so it never shares the minute of the
  // "stop drinking now" notice; without one, reminders end 30 min before sleep as before.
  const sleepStopMin =
    cutoffMin > 0
      ? (getDrinkingWindowEndMinute(wakeTimeMin, sleepTimeMin, cutoffMin) - 20 + 1440) % 1440
      : (sleepTimeMin - 30 + 1440) % 1440;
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
      // Custom times too: no water is suggested between the bedtime cutoff and wake-up.
      if (isInBedtimeCutoff(minOfDay, wakeTimeMin, sleepTimeMin, cutoffMin)) continue;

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

/** How many days ahead the "stop drinking now" notice is kept scheduled (it is re-planned every reconcile). */
const BEDTIME_NOTICE_DAYS = 2;

/**
 * When the "stop drinking now, bedtime is near" notice fires: at `sleep − cutoff` on the next days, under the
 * same rules as reminders (enabled, not paused, active day, not in quiet hours, not on a day whose goal is met
 * with "stop when goal met"). Empty when there is no cutoff.
 */
export function computeBedtimeNoticeTimestamps(input: ReminderPlannerInput): Date[] {
  const cutoffMin = input.settings.bedtimeCutoffMin ?? 0;
  if (!input.settings.remindersEnabled || cutoffMin <= 0) return [];
  const { wakeTimeMin, sleepTimeMin, dayRolloverMode } = input.profile;
  const pausedUntilMs = input.settings.remindersPausedUntil
    ? new Date(input.settings.remindersPausedUntil).getTime()
    : 0;
  const earliestMs = Math.max(
    input.now.getTime() + 60_000,
    Number.isFinite(pausedUntilMs) ? pausedUntilMs : 0,
    input.suppressUntilEpochMs ?? 0,
  );
  const endMin = getDrinkingWindowEndMinute(wakeTimeMin, sleepTimeMin, cutoffMin);
  const todayLogical = getLogicalDateKey(input.now, wakeTimeMin, sleepTimeMin, dayRolloverMode);
  const out: Date[] = [];
  for (let dayOffset = 0; dayOffset <= BEDTIME_NOTICE_DAYS && out.length < BEDTIME_NOTICE_DAYS; dayOffset++) {
    const at = new Date(
      input.now.getFullYear(),
      input.now.getMonth(),
      input.now.getDate() + dayOffset,
      Math.floor(endMin / 60),
      endMin % 60,
      0,
      0,
    );
    if (at.getTime() < earliestMs) continue;
    if ((input.settings.reminderActiveDaysMask & (1 << at.getDay())) === 0) continue;
    const quiet = input.settings.quietHours.some((qh) =>
      isMinuteWithinWindow(endMin, parseTimeHmToMinutes(qh.startHm), parseTimeHmToMinutes(qh.endHm)),
    );
    if (quiet) continue;
    if (
      input.settings.stopWhenGoalMet &&
      input.todayGoalMet &&
      getLogicalDateKey(at, wakeTimeMin, sleepTimeMin, dayRolloverMode) === todayLogical
    ) {
      continue;
    }
    out.push(at);
  }
  return out;
}

/** Id of the bedtime notice; shares the `hid_` prefix so the hydration reconcile owns it. */
export function bedtimeNoticeId(date: Date): string {
  return hydrationReminderId(date).replace(HYDRATION_ID_PREFIX, `${HYDRATION_ID_PREFIX}bed_`);
}

/** True when `date` falls between the bedtime cutoff and wake-up (no water should be suggested). */
export function isWaterDiscouragedAt(
  date: Date,
  profile: Pick<UserProfile, 'wakeTimeMin' | 'sleepTimeMin'>,
  settings: Pick<AppSettings, 'bedtimeCutoffMin'>,
): boolean {
  return isInBedtimeCutoff(
    date.getHours() * 60 + date.getMinutes(),
    profile.wakeTimeMin,
    profile.sleepTimeMin,
    settings.bedtimeCutoffMin,
  );
}

// ============================================================================
// Native OS Scheduling & Interactive Notification Handlers
// ============================================================================

export type NotificationResponseOutcome =
  | { type: 'water_logged'; ml: number }
  /** A cup button was tapped but nothing was saved; the tap can be retried. */
  | { type: 'log_failed' }
  | { type: 'snoozed' }
  | { type: 'open'; kind: NotificationKind }
  | { type: 'ignored' };

/** A quick-log button as carried by a reminder: enough to log it even if the cup was deleted since. */
export interface NotificationCup {
  id: string | null;
  ml: number;
  name: string;
}

type HydrationNotificationData = {
  kind?: NotificationKind;
  cups?: NotificationCup[];
  // Reminders scheduled by older builds (two fixed buttons).
  cup1Ml?: number;
  cup2Ml?: number;
  cup1Id?: string | null;
  cup2Id?: string | null;
};

/** One action per notification cup, in order. `DRINK_CUP_1/2` keep the ids older reminders used. */
export const DRINK_ACTION_IDS = ['DRINK_CUP_1', 'DRINK_CUP_2', 'DRINK_CUP_3'] as const;
export const SNOOZE_ACTION_ID = 'SNOOZE_30M';
/** The one confirmation (or error) left in the tray after a button tap; each new one replaces it. */
export const WATER_FEEDBACK_ID = `${FEEDBACK_ID_PREFIX}status`;

/** Translated Android channel names; re-run after a language change to rename them. */
export function syncNotificationChannels(): Promise<void> {
  return ensureNotificationChannels({
    hydration: i18n.t('notifications.channels.hydration'),
    hydrationFeedback: i18n.t('notifications.channels.hydrationFeedback'),
    workoutAlerts: i18n.t('notifications.channels.workoutAlerts'),
    workoutOngoing: i18n.t('notifications.channels.workoutOngoing'),
    focusAlerts: i18n.t('notifications.channels.focusAlerts'),
  });
}

/** The cup behind a button, from the reminder's own payload (or the two fixed cups of older reminders). */
export function cupForAction(data: HydrationNotificationData, actionId: string): NotificationCup | null {
  const index = (DRINK_ACTION_IDS as readonly string[]).indexOf(actionId);
  if (index < 0) return null;
  if (Array.isArray(data.cups)) {
    const cup = data.cups[index];
    return cup && Number(cup.ml) > 0 ? { id: cup.id ?? null, ml: Number(cup.ml), name: String(cup.name ?? '') } : null;
  }
  if (index === 0) return { id: data.cup1Id ?? null, ml: Number(data.cup1Ml ?? 250), name: '' };
  if (index === 1) return { id: data.cup2Id ?? null, ml: Number(data.cup2Ml ?? 500), name: '' };
  return null;
}

/**
 * Saves a cup tapped on a notification, like a quick log in the app: the cup as it is now (volume, unit,
 * drink) when it still exists, otherwise the volume the reminder carried. Throws if SQLite fails.
 */
function logNotificationCup(cup: NotificationCup): { ml: number; logicalDate: string } {
  const profile = getUserProfile();
  const settings = getAppSettings();
  const logicalDate = getLogicalDateKey(new Date(), profile.wakeTimeMin, profile.sleepTimeMin, profile.dayRolloverMode);
  const container = cup.id ? getActiveContainers().find((c) => c.id === cup.id) : undefined;
  const log = addHydrationLog({
    logicalDate,
    value: container ? container.originalValue : cup.ml,
    unit: container ? container.originalUnit : 'ml',
    containerId: container?.id ?? null,
    containerNameSnapshot: container?.name ?? (cup.name || null),
    beverageType: container && settings.beverageTypesEnabled ? container.defaultBeverageType : 'WATER',
    source: 'NOTIFICATION_ACTION',
  });
  return { ml: log.volumeMl, logicalDate };
}

export interface WaterFeedbackText {
  title: string;
  body: string;
}

/** Confirmation shown after a button tap: what was logged and where the day stands now. */
export function buildWaterLoggedFeedback(input: {
  ml: number;
  progress: Pick<DailyHydrationProgress, 'consumedEffectiveMl' | 'totalGoalMl' | 'remainingMl' | 'percentage' | 'goalMet'>;
  volumeUnit: AppSettings['volumeUnit'];
  locale: string;
}): WaterFeedbackText {
  const v = (ml: number) => formatVolumeSmart(ml, input.volumeUnit, input.locale);
  const { progress } = input;
  return {
    title: i18n.t('hydration.reminders.loggedTitle', { amount: v(input.ml) }),
    body: progress.goalMet
      ? i18n.t('hydration.reminders.loggedBodyGoalMet', { consumed: v(progress.consumedEffectiveMl), goal: v(progress.totalGoalMl) })
      : i18n.t('hydration.reminders.loggedBody', {
          consumed: v(progress.consumedEffectiveMl),
          goal: v(progress.totalGoalMl),
          pct: Math.round(progress.percentage),
          left: v(progress.remainingMl),
        }),
  };
}

async function presentWaterFeedback(result: { ok: true; ml: number; logicalDate: string } | { ok: false }): Promise<void> {
  try {
    let text: WaterFeedbackText;
    if (result.ok) {
      const settings = getAppSettings();
      text = buildWaterLoggedFeedback({
        ml: result.ml,
        progress: getHydrationProgressForDate(result.logicalDate),
        volumeUnit: settings.volumeUnit,
        locale: resolveEffectiveLocale(settings.localeMode),
      });
    } else {
      text = { title: i18n.t('hydration.reminders.logFailedTitle'), body: i18n.t('hydration.reminders.logFailedBody') };
    }
    await Notifications.scheduleNotificationAsync({
      identifier: WATER_FEEDBACK_ID,
      content: { ...text, sound: false, data: { kind: 'hydration_reminder' } },
      // Quiet channel for confirmations (shade only); an error uses the reminders channel so it is noticed.
      trigger: Platform.OS === 'android' ? { channelId: result.ok ? CHANNEL_HYDRATION_FEEDBACK : CHANNEL_HYDRATION } : null,
    });
  } catch {
    // Feedback is best-effort: the log itself is already saved (or reported by the caller).
  }
}

/**
 * Applies one notification response. Shared by the live listener, the Android background task and the
 * cold-start check, and de-duplicated so a tap never logs water twice (`RF-HID-011`).
 */
export async function handleNotificationResponse(
  response: Notifications.NotificationResponse,
): Promise<NotificationResponseOutcome> {
  const key = notificationResponseKey(response);
  if (!claimNotificationResponse(key)) return { type: 'ignored' };

  const actionId = response.actionIdentifier;
  const requestId = response.notification.request.identifier;
  const data = notificationContentData(response.notification.request.content) as HydrationNotificationData;

  if ((DRINK_ACTION_IDS as readonly string[]).includes(actionId)) {
    let logged: { ml: number; logicalDate: string };
    try {
      const cup = cupForAction(data, actionId);
      if (!cup) throw new Error('No cup for this button');
      logged = logNotificationCup(cup);
    } catch {
      // Nothing was saved: forget the tap so the same button can be tried again, keep the reminder, say so.
      releaseNotificationResponse(key);
      await presentWaterFeedback({ ok: false });
      return { type: 'log_failed' };
    }
    await safeDismiss(requestId);
    await presentWaterFeedback({ ok: true, ...logged });
    return { type: 'water_logged', ml: logged.ml };
  }

  if (actionId === SNOOZE_ACTION_ID) {
    await safeDismiss(requestId);
    await scheduleSingleSnoozeNotification(30);
    return { type: 'snoozed' };
  }

  if (actionId === Notifications.DEFAULT_ACTION_IDENTIFIER) {
    const kind: NotificationKind = requestId.startsWith(FOCUS_ID_PREFIX) || data.kind === 'focus'
      ? 'focus'
      : requestId.startsWith(WORKOUT_ID_PREFIX) || data.kind === 'workout'
        ? 'workout'
        : 'hydration_reminder';
    if (requestId === WATER_FEEDBACK_ID) await safeDismiss(requestId);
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

type OutcomeListener = (outcome: NotificationResponseOutcome) => void;

let listenerSubscription: { remove(): void } | null = null;
let appOutcomeListener: OutcomeListener | null = null;
let pendingOutcomes: NotificationResponseOutcome[] = [];

/**
 * Subscribes to notification taps as early as possible (module scope, before the app renders), as iOS
 * delivers button taps of a closed app to this listener. Until the app layer is ready, `whileAppNotReady`
 * updates the reminders and widget itself and the outcome waits for `initializeNotificationRuntime`.
 */
export function installNotificationResponseListener(whileAppNotReady?: OutcomeListener): void {
  if (listenerSubscription) return;
  try {
    listenerSubscription = Notifications.addNotificationResponseReceivedListener((response) => {
      void handleNotificationResponse(response).then((outcome) => {
        if (outcome.type === 'ignored') return;
        if (appOutcomeListener) {
          appOutcomeListener(outcome);
        } else {
          whileAppNotReady?.(outcome);
          pendingOutcomes = [...pendingOutcomes, outcome].slice(-5);
        }
      });
    });
  } catch {
    // Safe no-op in Jest
  }
}

/**
 * Installs the foreground handler, the Android channels and the live response listener. Idempotent.
 * `onOutcome` lets the app layer refresh state, the widget and navigation (taps seen before it was set
 * are replayed to it once).
 */
export function initializeNotificationRuntime(onOutcome?: OutcomeListener): void {
  try {
    installNotificationHandler();
    void syncNotificationChannels();
  } catch {
    // Safe no-op in Jest
  }
  installNotificationResponseListener();
  if (onOutcome) {
    appOutcomeListener = onOutcome;
    const queued = pendingOutcomes;
    pendingOutcomes = [];
    queued.forEach(onOutcome);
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

/** Builds the interactive payload carried by every water reminder: the cups behind its buttons. */
export function buildHydrationNotificationData(
  notificationCups: Pick<HydrationContainer, 'id' | 'capacityMl' | 'name'>[],
): { kind: 'hydration_reminder'; cups: NotificationCup[] } {
  return {
    kind: 'hydration_reminder',
    cups: notificationCups
      .slice(0, MAX_NOTIFICATION_CONTAINERS)
      .map((c) => ({ id: c.id, ml: c.capacityMl, name: c.name })),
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

const VOLUME_IN_NAME = /\s*\d+(?:[.,]\d+)?\s*(?:ml|l|fl\s?oz|oz)\b\.?/gi;
const MAX_BUTTON_NAME = 12;

/**
 * Button text: the volume first (the part that matters when the OS truncates), then the cup's name
 * without a volume it may already contain. "Garrafa 500 ml" → "+500 ml · Garrafa".
 */
export function notificationCupLabel(
  cup: Pick<HydrationContainer, 'name' | 'capacityMl' | 'originalValue' | 'originalUnit'>,
  volumeUnit: AppSettings['volumeUnit'],
  locale: string,
): string {
  const volume = `+${formatVolume(cup.capacityMl, volumeUnit, locale, cup.originalValue, cup.originalUnit)}`;
  const name = cup.name.replace(VOLUME_IN_NAME, ' ').replace(/\s+/g, ' ').trim();
  if (!name) return volume;
  const short = name.length > MAX_BUTTON_NAME ? `${name.slice(0, MAX_BUTTON_NAME - 1).trimEnd()}…` : name;
  return `${volume} · ${short}`;
}

/**
 * The reminder's buttons: one per notification cup, then "Snooze 30 min". Android shows at most three
 * buttons, so with three cups the snooze button is left out there (iOS lists them all).
 */
export function buildHydrationCategoryActions(
  notificationCups: Pick<HydrationContainer, 'name' | 'capacityMl' | 'originalValue' | 'originalUnit'>[],
  volumeUnit: AppSettings['volumeUnit'],
  locale: string,
  os: string = Platform.OS,
): Notifications.NotificationAction[] {
  const cups = notificationCups.slice(0, MAX_NOTIFICATION_CONTAINERS);
  const actions: Notifications.NotificationAction[] = cups.map((cup, i) => ({
    identifier: DRINK_ACTION_IDS[i]!,
    buttonTitle: notificationCupLabel(cup, volumeUnit, locale),
    options: { opensAppToForeground: false },
  }));
  if (os !== 'android' || actions.length < 3) {
    actions.push({
      identifier: SNOOZE_ACTION_ID,
      buttonTitle: i18n.t('hydration.reminders.actionSnooze'),
      options: { opensAppToForeground: false },
    });
  }
  return actions;
}

export async function registerInteractiveHydrationCategory(
  notificationCups: HydrationContainer[],
  volumeUnit: AppSettings['volumeUnit'],
  locale: string,
): Promise<void> {
  try {
    await Notifications.setNotificationCategoryAsync(
      HYDRATION_CATEGORY_ID,
      buildHydrationCategoryActions(notificationCups, volumeUnit, locale),
    );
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

  const plannerInput: ReminderPlannerInput = {
    now,
    profile,
    settings,
    todayRemainingMl: progress.remainingMl,
    todayGoalMet: progress.goalMet,
    defaultCupMl: containers[0]?.capacityMl ?? 250,
    suppressUntilEpochMs: options.suppressUntilEpochMs,
  };
  const bedtimeNotices = computeBedtimeNoticeTimestamps(plannerInput);
  // The notices share the 48 hydration slots: the farthest reminders give way.
  const dates = computeHydrationReminderTimestamps(plannerInput).slice(
    0,
    MAX_HYDRATION_NOTIFICATION_SLOTS - bedtimeNotices.length,
  );

  try {
    const perm = await getNotificationPermissionStatus();
    if (perm !== 'granted') {
      return { scheduledCount: 0, nextTriggerAt: dates[0] ?? null, upcoming: dates };
    }

    // The button labels only change with the notification cups, the unit or the language.
    const notificationCups = pickNotificationContainers(containers);
    const categoryKey = JSON.stringify([
      notificationCups.map((c) => [c.id, c.name, c.capacityMl, c.originalValue, c.originalUnit]),
      settings.volumeUnit,
      locale,
      i18n.language,
    ]);
    if (categoryKey !== registeredCategoryKey) {
      await registerInteractiveHydrationCategory(notificationCups, settings.volumeUnit, locale);
      registeredCategoryKey = categoryKey;
    }

    const remainingFormatted = formatVolume(
      progress.remainingMl > 0 ? progress.remainingMl : progress.totalGoalMl,
      settings.volumeUnit,
      locale,
    );
    const title = i18n.t('hydration.reminders.notificationTitle');
    const data = buildHydrationNotificationData(notificationCups);
    const ordinals = ordinalWithinDay(dates);

    const bedtimeContent: Notifications.NotificationContentInput = {
      title: i18n.t('hydration.reminders.bedtimeTitle'),
      body: i18n.t('hydration.reminders.bedtimeBody', {
        time: formatDate(
          new Date(2000, 0, 1, Math.floor(profile.sleepTimeMin / 60), profile.sleepTimeMin % 60),
          locale,
          { hour: '2-digit', minute: '2-digit' },
        ),
      }),
      sound: settings.reminderSoundId === 'mute' ? false : 'default',
      data: { kind: 'hydration_reminder' },
    };

    // Only `hid_*` notifications are touched, so active workout `trn_*` notifications stay intact.
    await applyHydrationPlan([
      ...bedtimeNotices.map((date) => ({ identifier: bedtimeNoticeId(date), date, content: bedtimeContent })),
      ...dates.map((date, i) => ({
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
    ]);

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
    const at = new Date(Date.now() + minutes * 60_000);
    // A snooze that would land after the bedtime cutoff is dropped: no water is suggested before sleep.
    if (isWaterDiscouragedAt(at, profile, settings)) return;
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
        data: buildHydrationNotificationData(pickNotificationContainers(containers)),
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: at,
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
    // Registered again (not cached): this is also how a changed set of notification cups gets tried out.
    await registerInteractiveHydrationCategory(pickNotificationContainers(containers), volumeUnit, locale);
    registeredCategoryKey = null;
    await Notifications.scheduleNotificationAsync({
      identifier: `${HYDRATION_ID_PREFIX}test_preview`,
      content: {
        title: i18n.t('hydration.reminders.notificationTitle'),
        body: hydrationReminderBody(0, formatVolume(500, volumeUnit, locale)),
        categoryIdentifier: HYDRATION_CATEGORY_ID,
        data: buildHydrationNotificationData(pickNotificationContainers(containers)),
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
