import * as Notifications from 'expo-notifications';
import { getActiveContainers, pickNotificationContainers } from '@/entities/hydration-log';
import type { FocusPhaseKind } from '@/entities/focus';
import { getAppSettings } from '@/entities/app-settings';
import { getUserProfile } from '@/entities/user-profile';
import { buildHydrationNotificationData, isWaterDiscouragedAt } from '@/features/schedule-hydration-reminders';
import { i18n } from '@/shared/i18n';
import {
  androidChannel,
  CHANNEL_FOCUS_ALERTS,
  FOCUS_ID_PREFIX,
  HYDRATION_CATEGORY_ID,
} from '@/shared/notifications';

export interface PlannedPhaseEnd {
  /** Phase that ends at `atMs`. */
  phase: FocusPhaseKind;
  atMs: number;
  /** Phase that follows it. */
  next: FocusPhaseKind;
}

const idFor = (i: number) => `${FOCUS_ID_PREFIX}end_${i}`;

/** Cancels every pending focus alert. */
export async function cancelFocusAlerts(): Promise<void> {
  try {
    const all = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      all
        .filter((n) => n.identifier.startsWith(FOCUS_ID_PREFIX))
        .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
    );
  } catch {
    // Ignore
  }
}

/**
 * Schedules the end of the running phase (and of the one after it when it starts on its own), so the user
 * hears it even if the OS suspended the app. At most two `fcs_*` slots. The end of a focus session carries
 * the water reminder's cup buttons, so water can be logged from the notification.
 */
export async function scheduleFocusAlerts(ends: PlannedPhaseEnd[], waterButtons: boolean): Promise<void> {
  await cancelFocusAlerts();
  try {
    if (!(await Notifications.getPermissionsAsync()).granted) return;
    const cups = waterButtons ? pickNotificationContainers(getActiveContainers()) : [];
    const profile = waterButtons ? getUserProfile() : null;
    const appSettings = waterButtons ? getAppSettings() : null;
    await Promise.all(
      ends.slice(0, 2).map((end, i) => {
        if (end.atMs - Date.now() < 2_000) return Promise.resolve();
        const focusEnded = end.phase === 'FOCUS';
        // No cup buttons after the bedtime cutoff: water is not suggested right before sleep.
        const withWater =
          focusEnded &&
          cups.length > 0 &&
          !!profile &&
          !!appSettings &&
          !isWaterDiscouragedAt(new Date(end.atMs), profile, appSettings);
        return Notifications.scheduleNotificationAsync({
          identifier: idFor(i),
          content: {
            title: i18n.t(focusEnded ? 'ui.focus.alerts.focusDoneTitle' : 'ui.focus.alerts.breakDoneTitle'),
            body: i18n.t(
              focusEnded
                ? end.next === 'LONG_BREAK'
                  ? 'ui.focus.alerts.focusDoneLongBody'
                  : 'ui.focus.alerts.focusDoneBody'
                : 'ui.focus.alerts.breakDoneBody',
            ),
            sound: 'default',
            interruptionLevel: 'timeSensitive',
            ...(withWater ? { categoryIdentifier: HYDRATION_CATEGORY_ID } : {}),
            data: withWater ? { ...buildHydrationNotificationData(cups), kind: 'focus' } : { kind: 'focus' },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: new Date(end.atMs),
            ...androidChannel(CHANNEL_FOCUS_ALERTS),
          },
        });
      }),
    );
  } catch {
    // Alerts are a safety net; the screen plays its own cue.
  }
}
