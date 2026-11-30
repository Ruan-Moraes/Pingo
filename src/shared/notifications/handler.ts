import * as Notifications from 'expo-notifications';
import { FEEDBACK_ID_PREFIX, FOCUS_ID_PREFIX, HYDRATION_ID_PREFIX, WORKOUT_ONGOING_ID } from './channels';

/**
 * What the workout player is doing while it is on screen. The foreground handler reads it to keep
 * water banners out of a work set (`RF-HID-012`, `RN-018`).
 */
let foregroundWorkoutPhase: string | null = null;
let suppressHydrationDuringWork = true;

export function setWorkoutForeground(phase: string | null, suppressDuringWork = true): void {
  foregroundWorkoutPhase = phase;
  suppressHydrationDuringWork = suppressDuringWork;
}

/** True while a focus phase runs with "mute water reminders during focus" on (Focus module). */
let focusQuiet = false;

export function setFocusForeground(quiet: boolean): void {
  focusQuiet = quiet;
}

export interface ForegroundPresentation {
  banner: boolean;
  list: boolean;
  sound: boolean;
}

/** Pure decision, exported for tests. */
export function foregroundPresentationFor(identifier: string): ForegroundPresentation {
  // The sticky workout row belongs in the shade, but must never pop over the player.
  if (identifier === WORKOUT_ONGOING_ID) return { banner: false, list: true, sound: false };
  // The focus screen plays its own cue when a phase ends; the scheduled alert is only for the background.
  if (identifier.startsWith(FOCUS_ID_PREFIX)) return { banner: false, list: false, sound: false };
  const water = identifier.startsWith(HYDRATION_ID_PREFIX) || identifier.startsWith(FEEDBACK_ID_PREFIX);
  if (water && focusQuiet) return { banner: false, list: true, sound: false };
  if (water && suppressHydrationDuringWork) {
    if (foregroundWorkoutPhase === 'PREP' || foregroundWorkoutPhase === 'WORK') {
      return { banner: false, list: true, sound: false };
    }
  }
  return { banner: true, list: true, sound: true };
}

let installed = false;

export function installNotificationHandler(): void {
  if (installed) return;
  installed = true;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async (notification) => {
        const p = foregroundPresentationFor(notification.request.identifier);
        return {
          shouldPlaySound: p.sound,
          shouldSetBadge: false,
          shouldShowBanner: p.banner,
          shouldShowList: p.list,
        };
      },
    });
  } catch {
    // Safe no-op in Jest
  }
}
