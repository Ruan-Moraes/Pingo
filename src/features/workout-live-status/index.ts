import * as Notifications from 'expo-notifications';
import type { TimerSnapshot } from '@/features/run-workout-session/timerEngine';
import { i18n } from '@/shared/i18n';
import {
  androidChannel,
  CHANNEL_WORKOUT_ALERTS,
  WORKOUT_ID_PREFIX,
  WORKOUT_ONGOING_ID,
} from '@/shared/notifications';
import { buildUpcomingWorkoutStatus, buildWorkoutStatusContent, type LiveSurfaceExtras } from './content';
import { endLiveSurface, endOrphanedLiveSurfaces, showLiveSurface } from './liveSurface';

export {
  buildUpcomingWorkoutStatus,
  buildWorkoutStatusContent,
  phaseColorHex,
  type LiveSurfaceExtras,
  type WorkoutStatusContent,
} from './content';

let lastShownKey: string | null = null;

/** Skips re-posting identical content (the player emits several events per step change). */
function contentKey(snap: TimerSnapshot): string {
  return `${snap.state}|${snap.currentStepIndex}|${Math.round(snap.stepRemainingMs / 1000)}`;
}

function extrasFor(snap: TimerSnapshot, now: number): LiveSurfaceExtras {
  const t = i18n.t.bind(i18n);
  const { upcoming, endsWith } = buildUpcomingWorkoutStatus(snap, { now });
  if (endsWith === 'completion') {
    return { upcoming, finishedTitle: t('workouts.player.phases.DONE'), finishedText: t('workouts.player.voiceCues.completed') };
  }
  if (endsWith === 'blockGate') {
    return { upcoming, finishedTitle: t('workouts.player.startNextBlock'), finishedText: t('workouts.player.waitingBlockConfirm') };
  }
  return { upcoming };
}

/**
 * Starts or refreshes the "workout in progress" surface (`RF-TRN-017`): a foreground-service
 * notification with countdown and progress bar on Android, a Live Activity on iOS. Call it on start, on
 * every step change and on pause/resume; between calls the surfaces count down on their own.
 */
export function updateWorkoutLiveStatus(snap: TimerSnapshot): void {
  const key = contentKey(snap);
  if (key === lastShownKey) return;
  lastShownKey = key;
  const now = Date.now();
  void showLiveSurface(buildWorkoutStatusContent(snap, { now }), extrasFor(snap, now));
}

export function endWorkoutLiveStatus(): void {
  lastShownKey = null;
  void endLiveSurface();
}

/** At launch, with no checkpoint to resume, removes surfaces a killed session left behind. */
export function endOrphanedWorkoutLiveStatus(): void {
  lastShownKey = null;
  void endOrphanedLiveSurfaces();
}

async function hasNotificationPermission(): Promise<boolean> {
  try {
    return (await Notifications.getPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

/** Cancels pending workout alerts (`trn_*`). The sticky row is managed by the live status above. */
export async function clearWorkoutBackgroundNotifications(): Promise<void> {
  try {
    const existing = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      existing
        .filter((n) => n.identifier.startsWith(WORKOUT_ID_PREFIX) && n.identifier !== WORKOUT_ONGOING_ID)
        .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
    );
  } catch {
    // Ignore
  }
}

/**
 * Safety net for the moment the app leaves the screen mid-workout: one alert at the planned end, in
 * case the OS suspends the JS timer and the voice cue never plays.
 */
export async function scheduleWorkoutCompletionSafetyNotification(
  workoutName: string,
  remainingMs: number,
): Promise<void> {
  if (remainingMs < 3_000) return;
  try {
    await clearWorkoutBackgroundNotifications();
    if (!(await hasNotificationPermission())) return;

    await Notifications.scheduleNotificationAsync({
      identifier: `${WORKOUT_ID_PREFIX}completion`,
      content: {
        title: i18n.t('workouts.player.phases.DONE'),
        body: `${workoutName} — ${i18n.t('workouts.player.voiceCues.completed')}`,
        sound: 'default',
        interruptionLevel: 'timeSensitive',
        data: { kind: 'workout' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(Date.now() + remainingMs),
        ...androidChannel(CHANNEL_WORKOUT_ALERTS),
      },
    });
  } catch {
    // Ignore
  }
}
