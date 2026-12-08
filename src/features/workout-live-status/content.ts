import type { CompiledTimelineStep } from '@/entities/workout';
import type { TimerSnapshot } from '@/features/run-workout-session/timerEngine';
import { i18n } from '@/shared/i18n';
import { formatDurationClock } from '@/shared/lib/units';

export type WorkoutStatusPhase = CompiledTimelineStep['phase'] | 'DONE';

/**
 * Everything the lock-screen surfaces show for a running workout, already translated and formatted:
 * the Android sticky notification, the iOS Live Activity and the background safety alerts.
 */
export interface WorkoutStatusContent {
  workoutName: string;
  phase: WorkoutStatusPhase;
  /** "TRABALHO" */
  phaseLabel: string;
  /** "Série 3/8", only for work sets of a multi-set block. */
  setLabel: string | null;
  /** "DESCANSO · 0:30", or null on the last step. */
  nextLabel: string | null;
  /** "TRABALHO · Série 3/8" */
  title: string;
  /** "A seguir: DESCANSO · 0:30 · termina às 18:42", or "Pausado · 0:42 restantes". */
  body: string;
  paused: boolean;
  /** Wall-clock start and end of the current step; null while paused and for open-ended stopwatch steps. */
  stepStartedAtMs: number | null;
  stepEndsAtMs: number | null;
  /** Time left in the step, for the frozen label shown while paused. */
  stepRemainingLabel: string;
  /** Step progress (0..1) when the content was built; the surfaces animate it from start/end while running. */
  progress: number;
  /** Wall-clock start of an open-ended stopwatch step that is running (counts up), else null. */
  countUpFromMs: number | null;
  colorHex: string;
  /** Which module owns the surface (the Focus module reuses it); taps route there. Default: workout. */
  kind?: 'workout' | 'focus';
  /** SF Symbol overriding the phase's default (iOS). */
  symbol?: string;
}

export function phaseColorHex(snap: Pick<TimerSnapshot, 'state' | 'currentStep'>): string {
  const cfg = snap.currentStep.effectiveConfig;
  if (snap.state === 'COMPLETED') return cfg.doneColorHex;
  switch (snap.currentStep.phase) {
    case 'PREP':
      return cfg.prepColorHex;
    case 'WORK':
      return cfg.workColorHex;
    case 'REST':
      return cfg.restColorHex;
    default:
      return cfg.transitionColorHex;
  }
}

function stepDurationMs(step: CompiledTimelineStep): number {
  return step.baseDurationMs + step.adjustedDeltaMs;
}

export function buildWorkoutStatusContent(
  snap: TimerSnapshot,
  options: { now?: number; locale?: string } = {},
): WorkoutStatusContent {
  const now = options.now ?? Date.now();
  const locale = options.locale ?? i18n.language;
  const t = i18n.t.bind(i18n);
  const step = snap.currentStep;
  const done = snap.state === 'COMPLETED';
  const waiting = snap.state === 'WAITING_BLOCK_CONFIRM';
  // Waiting for the next block to be confirmed is frozen like a pause: nothing counts until the user acts.
  const paused = snap.state === 'PAUSED' || waiting;
  const phase: WorkoutStatusPhase = done ? 'DONE' : step.phase;
  const phaseLabel = t(`workouts.player.phases.${phase}`);

  const setLabel =
    !done && step.phase === 'WORK' && step.setCount > 1
      ? t('workouts.player.setProgress', { current: step.setIndex + 1, total: step.setCount })
      : null;

  const nextLabel = snap.nextStep
    ? `${t(`workouts.player.phases.${snap.nextStep.phase}`)} · ${formatDurationClock(stepDurationMs(snap.nextStep))}`
    : null;

  const openEnded = snap.plan.isStopwatch && step.phase === 'WORK';
  const running = !done && !paused && !openEnded;
  const stepEndsAtMs = running ? now + snap.stepRemainingMs : null;
  const stepStartedAtMs = running ? now - snap.stepElapsedMs : null;
  const countUpFromMs = openEnded && !done && !paused ? now - snap.stepElapsedMs : null;
  const stepRemainingLabel = formatDurationClock(snap.stepRemainingMs, true);

  const title = setLabel ? `${phaseLabel} · ${setLabel}` : phaseLabel;

  let body: string;
  if (done) {
    body = snap.plan.workoutName;
  } else if (waiting) {
    body = t('workouts.player.waitingBlockConfirm');
  } else if (paused) {
    body = t('notifications.workout.pausedBody', { time: stepRemainingLabel });
  } else {
    const parts: string[] = [];
    parts.push(nextLabel ? t('workouts.player.nextUp', { title: nextLabel }) : t('workouts.player.lastStep'));
    if (!snap.plan.isStopwatch && snap.totalRemainingMs > 0) {
      const endsAt = new Date(now + snap.totalRemainingMs).toLocaleTimeString(locale, {
        hour: '2-digit',
        minute: '2-digit',
      });
      parts.push(t('notifications.workout.endsAt', { time: endsAt }));
    }
    body = parts.join(' · ');
  }

  return {
    workoutName: snap.plan.workoutName,
    phase,
    phaseLabel,
    setLabel,
    nextLabel,
    title,
    body,
    paused,
    stepStartedAtMs,
    stepEndsAtMs,
    stepRemainingLabel,
    progress: done ? 1 : waiting ? 1 : snap.stepProgress,
    countUpFromMs,
    colorHex: phaseColorHex(snap),
  };
}

function isBlockGate(steps: CompiledTimelineStep[], index: number): boolean {
  const step = steps[index]!;
  return (
    step.isLastStepOfBlock &&
    step.effectiveConfig.blockEndBehavior === 'MANUAL_CONFIRM' &&
    index < steps.length - 1
  );
}

/**
 * The steps after the current one, each with its own wall-clock start and end, so a surface that runs
 * without JS (the Android foreground service) can switch steps on time. Stops at the first block that
 * waits for a manual confirmation, since nothing advances past it on its own.
 */
export function buildUpcomingWorkoutStatus(
  snap: TimerSnapshot,
  options: { now?: number; locale?: string; limit?: number } = {},
): { upcoming: WorkoutStatusContent[]; endsWith: 'completion' | 'blockGate' | 'more' } {
  if (snap.state !== 'RUNNING') return { upcoming: [], endsWith: 'more' };
  const now = options.now ?? Date.now();
  const limit = options.limit ?? 80;
  const steps = snap.plan.steps;
  const upcoming: WorkoutStatusContent[] = [];
  let gate = isBlockGate(steps, snap.currentStepIndex);
  let i = snap.currentStepIndex + 1;
  for (; !gate && i < steps.length && upcoming.length < limit; i++) {
    const step = steps[i]!;
    const durationMs = step.endOffsetMs - step.startOffsetMs;
    const startsAt = now + (step.startOffsetMs - snap.totalTimelineElapsedMs);
    upcoming.push(
      buildWorkoutStatusContent(
        {
          ...snap,
          currentStep: step,
          nextStep: steps[i + 1] ?? null,
          currentStepIndex: i,
          stepElapsedMs: 0,
          stepRemainingMs: snap.plan.isStopwatch && step.phase === 'WORK' ? 0 : durationMs,
          stepTotalDurationMs: durationMs,
          stepProgress: 0,
          totalRemainingMs: Math.max(0, snap.plan.totalPlannedDurationMs - step.startOffsetMs),
        },
        { now: startsAt, locale: options.locale },
      ),
    );
    gate = isBlockGate(steps, i);
  }
  if (gate) return { upcoming, endsWith: 'blockGate' };
  // An open-ended stopwatch step never ends on its own.
  if (snap.plan.isStopwatch) return { upcoming, endsWith: 'more' };
  return { upcoming, endsWith: i >= steps.length ? 'completion' : 'more' };
}

/** What a surface needs beyond the current step to keep going on its own while the app is away. */
export interface LiveSurfaceExtras {
  /** Steps after the current one, in order (Android foreground service only). */
  upcoming?: WorkoutStatusContent[];
  /** Shown once the last segment ends (workout done, block waiting for confirmation, phase over). */
  finishedTitle?: string;
  finishedText?: string;
}
