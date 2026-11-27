import * as Notifications from 'expo-notifications';
import { AndroidImportance, AndroidNotificationVisibility } from 'expo-notifications';
import { Platform } from 'react-native';

/** Android channels. Users can tune each one separately in the OS settings (`RNF-006`). */
export const CHANNEL_HYDRATION = 'hydration-reminders';
/** Phase changes and the end of a workout: heads-up, with sound. */
export const CHANNEL_WORKOUT_ALERTS = 'workout-alerts';
/** The sticky "workout in progress" row: silent, never pops up. */
export const CHANNEL_WORKOUT_ONGOING = 'workout-ongoing';
/** Older builds used this one for everything workout-related. */
const LEGACY_CHANNEL_WORKOUT = 'active-workout';

export const HYDRATION_CATEGORY_ID = 'HYDROTEMPO_HYDRATION_ACTIONS';

/** Identifier prefixes split the 64-slot iOS budget between features (`RN-016`). */
export const HYDRATION_ID_PREFIX = 'hid_';
export const WORKOUT_ID_PREFIX = 'trn_';
export const WORKOUT_ONGOING_ID = 'trn_ongoing';

export type NotificationKind = 'hydration_reminder' | 'workout';

export interface ChannelLabels {
  hydration: string;
  workoutAlerts: string;
  workoutOngoing: string;
}

/** Creates (or renames, after a language change) the Android channels. No-op elsewhere. */
export async function ensureNotificationChannels(labels: ChannelLabels): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await Notifications.setNotificationChannelAsync(CHANNEL_HYDRATION, {
      name: labels.hydration,
      importance: AndroidImportance.HIGH,
      vibrationPattern: [0, 200, 100, 200],
      lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
    });
    await Notifications.setNotificationChannelAsync(CHANNEL_WORKOUT_ALERTS, {
      name: labels.workoutAlerts,
      importance: AndroidImportance.HIGH,
      vibrationPattern: [0, 300, 150, 300],
      lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
    });
    await Notifications.setNotificationChannelAsync(CHANNEL_WORKOUT_ONGOING, {
      name: labels.workoutOngoing,
      importance: AndroidImportance.LOW,
      sound: null,
      enableVibrate: false,
      showBadge: false,
      lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
    });
    await Notifications.deleteNotificationChannelAsync(LEGACY_CHANNEL_WORKOUT);
  } catch {
    // Channels are best-effort: Android falls back to the default channel.
  }
}

/** Spread into a trigger object; `channelId` lives on the trigger in SDK 58. */
export function androidChannel(channelId: string): { channelId?: string } {
  return Platform.OS === 'android' ? { channelId } : {};
}
