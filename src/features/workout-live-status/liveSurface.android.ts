import { requireOptionalNativeModule } from 'expo';
import * as Notifications from 'expo-notifications';
import { i18n } from '@/shared/i18n';
import { CHANNEL_WORKOUT_ONGOING, WORKOUT_ONGOING_ID } from '@/shared/notifications';
import type { LiveSurfaceExtras, WorkoutStatusContent } from './content';

interface LiveTimerNative {
  showOngoing(payloadJson: string): boolean;
  hideOngoing(): void;
}

/** `modules/live-timer`. Missing in Expo Go and Jest, where the plain sticky notification is used. */
const native = (() => {
  try {
    return requireOptionalNativeModule<LiveTimerNative>('LiveTimer');
  } catch {
    return null;
  }
})();

interface NativeSegment {
  title: string;
  text: string;
  startAtMs: number;
  endAtMs: number | null;
  clock: 'down' | 'up' | 'none';
  progress: number | null;
  colorHex: string;
}

function toSegment(c: WorkoutStatusContent, now: number): NativeSegment {
  if (!c.paused && c.stepStartedAtMs != null && c.stepEndsAtMs != null) {
    return {
      title: c.title,
      text: c.body,
      startAtMs: c.stepStartedAtMs,
      endAtMs: c.stepEndsAtMs,
      clock: 'down',
      progress: null,
      colorHex: c.colorHex,
    };
  }
  if (!c.paused && c.countUpFromMs != null) {
    return { title: c.title, text: c.body, startAtMs: c.countUpFromMs, endAtMs: null, clock: 'up', progress: null, colorHex: c.colorHex };
  }
  // Paused, waiting for a block confirmation, or done: a frozen bar and no clock.
  return { title: c.title, text: c.body, startAtMs: now, endAtMs: null, clock: 'none', progress: c.progress, colorHex: c.colorHex };
}

/**
 * Android: a foreground service (`modules/live-timer`) owns the "in progress" notification. It keeps the
 * app process alive in the background and redraws the countdown and the progress bar every second
 * natively, switching to the next steps on time even while the JS thread is paused.
 *
 * Falls back to a static sticky notification (`trn_ongoing`) when the module is unavailable or Android
 * refuses to start the service (only allowed while the app is in the foreground).
 */
export async function showLiveSurface(content: WorkoutStatusContent, extras: LiveSurfaceExtras = {}): Promise<void> {
  if (native) {
    const now = Date.now();
    const segments = [content, ...(extras.upcoming ?? [])].map((c) => toSegment(c, now));
    let shown = false;
    try {
      shown = native.showOngoing(
        JSON.stringify({
          channelId: CHANNEL_WORKOUT_ONGOING,
          channelName: i18n.t('notifications.channels.workoutOngoing'),
          subText: content.workoutName,
          colorHex: content.colorHex,
          segments,
          finishedTitle: extras.finishedTitle ?? null,
          finishedText: extras.finishedText ?? null,
        }),
      );
    } catch {
      shown = false;
    }
    if (shown) {
      await dismissStickyFallback();
      return;
    }
  }
  await showStickyFallback(content);
}

async function showStickyFallback(content: WorkoutStatusContent): Promise<void> {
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

async function dismissStickyFallback(): Promise<void> {
  try {
    await Notifications.dismissNotificationAsync(WORKOUT_ONGOING_ID);
  } catch {
    // Already gone
  }
}

export async function endLiveSurface(): Promise<void> {
  try {
    native?.hideOngoing();
  } catch {
    // Not running
  }
  await dismissStickyFallback();
}

export async function endOrphanedLiveSurfaces(): Promise<void> {
  await endLiveSurface();
}
