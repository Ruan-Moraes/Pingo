import type { LiveActivity, LiveActivityFactory } from 'expo-widgets';
import { i18n } from '@/shared/i18n';
import type { LiveSurfaceExtras, WorkoutStatusContent, WorkoutStatusPhase } from './content';
import type { WorkoutActivityProps } from './WorkoutActivity';

let factory: LiveActivityFactory<WorkoutActivityProps> | null | undefined;

/** Loaded on first use: the native module is missing in Expo Go and in Jest. */
function getFactory(): LiveActivityFactory<WorkoutActivityProps> | null {
  if (factory !== undefined) return factory;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    factory = (require('./WorkoutActivity') as { default: LiveActivityFactory<WorkoutActivityProps> }).default;
  } catch {
    factory = null;
  }
  return factory;
}

const PHASE_SYMBOL: Record<WorkoutStatusPhase, string> = {
  PREP: 'timer',
  WORK: 'flame.fill',
  REST: 'pause.circle.fill',
  TRANSITION: 'arrow.triangle.2.circlepath',
  DONE: 'checkmark.circle.fill',
};

const PLAYER_URL = 'hydrotempo://workouts/player';
const FOCUS_URL = 'hydrotempo://focus';

let current: LiveActivity<WorkoutActivityProps> | null = null;

function toProps(content: WorkoutStatusContent): WorkoutActivityProps {
  return {
    workoutName: content.workoutName,
    phaseLabel: content.phaseLabel,
    setLabel: content.setLabel,
    nextLabel: content.nextLabel,
    colorHex: content.colorHex,
    symbol: content.symbol ?? PHASE_SYMBOL[content.phase],
    paused: content.paused,
    stepStartedAtMs: content.stepStartedAtMs,
    stepEndsAtMs: content.stepEndsAtMs,
    stepRemainingLabel: content.stepRemainingLabel,
    progress: content.progress,
    pausedLabel: i18n.t('notifications.workout.paused'),
  };
}

/** The system dims the activity a little after the step should have ended without an update. */
function staleDateFor(content: WorkoutStatusContent): Date | undefined {
  return content.stepEndsAtMs != null ? new Date(content.stepEndsAtMs + 5_000) : undefined;
}

/**
 * iOS: a Live Activity on the lock screen and in the Dynamic Island (iOS 16.2+). Its countdown and
 * progress bar are native SwiftUI timers, so they keep moving while the app is suspended; the upcoming
 * steps are not needed (the app updates the activity when it runs again).
 */
export async function showLiveSurface(content: WorkoutStatusContent, _extras?: LiveSurfaceExtras): Promise<void> {
  const WorkoutActivity = getFactory();
  if (!WorkoutActivity) return;
  try {
    const props = toProps(content);
    const staleDate = staleDateFor(content);
    if (!current) current = WorkoutActivity.getInstances()[0] ?? null;
    if (current) {
      await current.update(props, staleDate);
    } else {
      current = WorkoutActivity.start(props, content.kind === 'focus' ? FOCUS_URL : PLAYER_URL, staleDate);
    }
  } catch {
    // Live Activities turned off by the user, or an iOS version without them
    current = null;
  }
}

export async function endLiveSurface(): Promise<void> {
  const WorkoutActivity = getFactory();
  if (!WorkoutActivity) return;
  const instances = (() => {
    try {
      return WorkoutActivity.getInstances();
    } catch {
      return [];
    }
  })();
  const all = current && !instances.some((a) => a.getId() === current?.getId()) ? [current, ...instances] : instances;
  current = null;
  await Promise.all(all.map((a) => a.end('immediate').catch(() => undefined)));
}

export async function endOrphanedLiveSurfaces(): Promise<void> {
  await endLiveSurface();
}
