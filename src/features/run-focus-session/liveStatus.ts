import { endLiveSurface, showLiveSurface } from '@/features/workout-live-status/liveSurface';
import type { WorkoutStatusContent } from '@/features/workout-live-status/content';
import { i18n } from '@/shared/i18n';
import { formatMinutesOfDay } from '@/shared/lib/logicalDate';
import type { FocusPhaseKind } from '@/entities/focus';
import type { FocusSnapshot } from './focusEngine';

/** Lock-screen colors (the surfaces have no app theme): the light-theme focus and water colors. */
const FOCUS_HEX = '#6544D6';
const BREAK_HEX = '#0E7692';

let lastKey: string | null = null;

const clock = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export function buildFocusStatusContent(
  snap: FocusSnapshot,
  next: { phase: FocusPhaseKind; minutes: number },
): WorkoutStatusContent {
  const t = i18n.t.bind(i18n);
  const isFocus = snap.phase === 'FOCUS';
  const paused = snap.state === 'PAUSED';
  const phaseLabel = t(`ui.focus.phase.${snap.phase}`);
  const nextLabel = t('ui.focus.nextUp', { phase: t(`ui.focus.phase.${next.phase}`).toLowerCase(), min: next.minutes });
  const ends = snap.endsAtWallMs;
  const endsAt = ends ? formatMinutesOfDay(new Date(ends).getHours() * 60 + new Date(ends).getMinutes(), i18n.language) : null;
  return {
    workoutName: snap.taskTitle ?? t('ui.focus.noTask'),
    phase: isFocus ? 'WORK' : 'REST',
    phaseLabel,
    setLabel: isFocus ? `${Math.min(snap.completedInCycle + 1, snap.longBreakEvery)}/${snap.longBreakEvery}` : null,
    nextLabel,
    title: phaseLabel,
    body: paused
      ? `${t('notifications.workout.paused')} · ${clock(snap.remainingMs)}`
      : endsAt
        ? `${nextLabel} · ${endsAt}`
        : nextLabel,
    paused,
    stepStartedAtMs: ends && !paused ? ends - snap.durationMs : null,
    stepEndsAtMs: ends && !paused ? ends : null,
    stepRemainingLabel: clock(snap.remainingMs),
    progress: Math.max(0, Math.min(1, snap.progress)),
    countUpFromMs: null,
    colorHex: isFocus ? FOCUS_HEX : BREAK_HEX,
    kind: 'focus',
    symbol: isFocus ? 'brain.head.profile' : 'cup.and.saucer.fill',
  };
}

/**
 * Shows the running focus cycle on the lock screen (iOS Live Activity, Android sticky notification),
 * reusing the workout surface. Updated only on real changes (start, pause, resume, phase change).
 */
export function updateFocusLiveStatus(snap: FocusSnapshot, next: { phase: FocusPhaseKind; minutes: number }): void {
  if (snap.state === 'IDLE') {
    endFocusLiveStatus();
    return;
  }
  const key = `${snap.state}|${snap.phase}|${snap.endsAtWallMs ?? Math.round(snap.remainingMs / 1000)}|${snap.taskId ?? ''}`;
  if (key === lastKey) return;
  lastKey = key;
  const t = i18n.t.bind(i18n);
  // Once the phase ends with the app away, the notification says so instead of sitting at 0:00.
  const focusEnded = snap.phase === 'FOCUS';
  void showLiveSurface(buildFocusStatusContent(snap, next), {
    finishedTitle: t(focusEnded ? 'ui.focus.alerts.focusDoneTitle' : 'ui.focus.alerts.breakDoneTitle'),
    finishedText: t(
      focusEnded
        ? next.phase === 'LONG_BREAK'
          ? 'ui.focus.alerts.focusDoneLongBody'
          : 'ui.focus.alerts.focusDoneBody'
        : 'ui.focus.alerts.breakDoneBody',
    ),
  });
}

export function endFocusLiveStatus(): void {
  if (lastKey === null) return;
  lastKey = null;
  void endLiveSurface();
}
