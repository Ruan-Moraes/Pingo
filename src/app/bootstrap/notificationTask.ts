import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { getAppSettings } from '@/entities/app-settings';
import { handleNotificationResponse } from '@/features/schedule-hydration-reminders';
import { getDb } from '@/shared/db/client';
import { applyAppLocale } from '@/shared/i18n';
import { refreshHydrationSurfaces } from './hydrationSurfaces';

/**
 * Runs when a reminder button ("+250 ml", "Adiar 30m") is tapped while the app is in the background
 * or closed. Android only: iOS delivers those taps to the live listener or, after a cold start, to
 * `getLastNotificationResponseAsync()`, both de-duplicated (`RF-HID-011`).
 *
 * Must be defined in module scope and imported before anything else renders (see `app/_layout.tsx`).
 */
export const NOTIFICATION_TASK = 'HYDROTEMPO_NOTIFICATION_TASK';

TaskManager.defineTask<Notifications.NotificationTaskPayload>(NOTIFICATION_TASK, async ({ data, error }) => {
  if (error || !data || !('actionIdentifier' in data)) {
    return Notifications.BackgroundNotificationTaskResult.NoData;
  }
  try {
    getDb(); // migrations + WAL, in case this is a headless start
    await applyAppLocale(getAppSettings().localeMode);
    const outcome = await handleNotificationResponse(data);
    if (outcome.type === 'water_logged' || outcome.type === 'snoozed') {
      await refreshHydrationSurfaces({ immediateWidget: true });
      return Notifications.BackgroundNotificationTaskResult.NewData;
    }
  } catch {
    return Notifications.BackgroundNotificationTaskResult.Failed;
  }
  return Notifications.BackgroundNotificationTaskResult.NoData;
});

void Notifications.registerTaskAsync(NOTIFICATION_TASK).catch(() => undefined);
