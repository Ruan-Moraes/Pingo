import * as Notifications from 'expo-notifications';
import { AndroidImportance, AndroidNotificationVisibility } from 'expo-notifications';
import { Platform } from 'react-native';

/** Android channels. Users can tune each one separately in the OS settings (`RNF-006`). */
export const CHANNEL_HYDRATION = 'hydration-reminders';
/** "Water logged" confirmations after a reminder button: in the shade only, no sound or pop-up. */
export const CHANNEL_HYDRATION_FEEDBACK = 'hydration-feedback';
/** Phase changes and the end of a workout: heads-up, with sound. */
export const CHANNEL_WORKOUT_ALERTS = 'workout-alerts';
/** The sticky "workout in progress" row: silent, never pops up. */
export const CHANNEL_WORKOUT_ONGOING = 'workout-ongoing';
/** End of a focus or break phase (Focus module): heads-up, with sound. */
export const CHANNEL_FOCUS_ALERTS = 'focus-alerts';
/** Older builds used this one for everything workout-related. */
const LEGACY_CHANNEL_WORKOUT = 'active-workout';

export const HYDRATION_CATEGORY_ID = 'HYDROTEMPO_HYDRATION_ACTIONS';

/** Identifier prefixes split the 64-slot iOS budget between features (`RN-016`). */
export const HYDRATION_ID_PREFIX = 'hid_';
export const WORKOUT_ID_PREFIX = 'trn_';
/** Shown (never scheduled) after a reminder button: kept apart from `hid_*`, which the planner manages. */
export const FEEDBACK_ID_PREFIX = 'hfb_';
export const WORKOUT_ONGOING_ID = 'trn_ongoing';
/**
 * Focus module alerts. Focus and workouts never run at the same time, so the one or two `fcs_*` alerts
 * fit inside the slots reserved for workouts and the hydration budget stays unchanged.
 */
export const FOCUS_ID_PREFIX = 'fcs_';
export const FOCUS_ONGOING_ID = 'fcs_ongoing';

export type NotificationKind = 'hydration_reminder' | 'workout' | 'focus';

export interface ChannelLabels {
  hydration: string;
  hydrationFeedback: string;
  workoutAlerts: string;
  workoutOngoing: string;
  /** Only passed while the Focus module is enabled. */
  focusAlerts?: string;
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
    await Notifications.setNotificationChannelAsync(CHANNEL_HYDRATION_FEEDBACK, {
      name: labels.hydrationFeedback,
      importance: AndroidImportance.LOW,
      sound: null,
      enableVibrate: false,
      showBadge: false,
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
    if (labels.focusAlerts) {
      await Notifications.setNotificationChannelAsync(CHANNEL_FOCUS_ALERTS, {
        name: labels.focusAlerts,
        importance: AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 120, 250],
        lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
      });
    }
    await Notifications.deleteNotificationChannelAsync(LEGACY_CHANNEL_WORKOUT);
  } catch {
    // Channels are best-effort: Android falls back to the default channel.
  }
}

/** Spread into a trigger object; `channelId` lives on the trigger in SDK 58. */
export function androidChannel(channelId: string): { channelId?: string } {
  return Platform.OS === 'android' ? { channelId } : {};
}
