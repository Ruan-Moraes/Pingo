import * as Notifications from 'expo-notifications';
import { CHANNEL_WORKOUT_ONGOING, WORKOUT_ONGOING_ID } from '@/shared/notifications';
import type { WorkoutStatusContent } from './content';

/**
 * Android: one sticky, silent notification (`trn_ongoing`) on the low-importance channel.
 * Re-posting with the same identifier replaces it in place, so it only changes on real events
 * (step change, pause, resume), never every second.
 */
export async function showLiveSurface(content: WorkoutStatusContent): Promise<void> {
  try {
    await Notifications.scheduleNotificationAsync({
      identifier: WORKOUT_ONGOING_ID,
      content: {
        title: content.title,
        body: content.body,
        subtitle: content.workoutName,
        sticky: true,
        autoDismiss: false,
        sound: false,
        color: content.colorHex,
        priority: Notifications.AndroidNotificationPriority.LOW,
        data: { kind: content.kind ?? 'workout' },
      },
      trigger: { channelId: CHANNEL_WORKOUT_ONGOING },
    });
  } catch {
    // No permission, or notifications disabled for the app
  }
}

export async function endLiveSurface(): Promise<void> {
  try {
    await Notifications.dismissNotificationAsync(WORKOUT_ONGOING_ID);
  } catch {
    // Already gone
  }
}

export async function endOrphanedLiveSurfaces(): Promise<void> {
  await endLiveSurface();
}
