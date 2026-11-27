import type { VolumeUnit } from '@/shared/lib/units';
import { formatVolume } from '@/shared/lib/units';

/**
 * What the home-screen widget shows. JSON-safe and pre-formatted, because the widget runtime cannot
 * import i18n, units or the theme.
 */
export interface HydroWidgetProps {
  /** 0..1 for the ring. */
  progress: number;
  /** "62%" */
  percentLabel: string;
  /** "1,2 / 2,5 L" */
  amountLabel: string;
  /** "Água hoje" */
  title: string;
  /** "Próximo lembrete 14:30", "Meta batida ✓", "Lembretes pausados"... */
  nextLabel: string;
  /** "🔥 5 dias", or empty when there is no streak. */
  streakLabel: string;
  goalMet: boolean;
  waterLightHex: string;
  waterDarkHex: string;
}

export interface HydroWidgetLabels {
  title: string;
  /** Receives the formatted time, e.g. `t('widget.nextReminder', { time })`. */
  nextReminder: (time: string) => string;
  goalMet: string;
  paused: string;
  off: string;
  noMoreToday: string;
  /** Receives the streak length; return '' for 0. */
  streak: (days: number) => string;
}

export interface HydroWidgetState {
  consumedMl: number;
  goalMl: number;
  /** Goal for a fresh day (no workout bonus yet), used for the entry after the day rolls over. */
  baseGoalMl: number;
  streakDays: number;
  remindersEnabled: boolean;
  remindersPaused: boolean;
  volumeUnit: VolumeUnit;
  locale: string;
  waterLightHex: string;
  waterDarkHex: string;
}

/** Liters from 1 000 ml, like the rest of the v2 UI ("1,52 L"). */
function vol(ml: number, unit: VolumeUnit, locale: string): string {
  if (unit === 'ml' && Math.abs(ml) >= 1000) return formatVolume(ml, 'L', locale);
  return formatVolume(ml, unit, locale);
}

function timeLabel(d: Date, locale: string): string {
  return d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
}

export function buildHydroWidgetProps(
  state: HydroWidgetState,
  nextReminderAt: Date | null,
  labels: HydroWidgetLabels,
): HydroWidgetProps {
  const goal = Math.max(1, state.goalMl);
  const ratio = Math.max(0, state.consumedMl) / goal;
  const goalMet = state.consumedMl >= goal;

  let nextLabel: string;
  if (goalMet) nextLabel = labels.goalMet;
  else if (!state.remindersEnabled) nextLabel = labels.off;
  else if (state.remindersPaused) nextLabel = labels.paused;
  else if (nextReminderAt) nextLabel = labels.nextReminder(timeLabel(nextReminderAt, state.locale));
  else nextLabel = labels.noMoreToday;

  return {
    progress: Math.min(1, ratio),
    percentLabel: `${Math.round(ratio * 100)}%`,
    amountLabel: `${vol(state.consumedMl, state.volumeUnit, state.locale)} / ${vol(goal, state.volumeUnit, state.locale)}`,
    title: labels.title,
    nextLabel,
    streakLabel: labels.streak(state.streakDays),
    goalMet,
    waterLightHex: state.waterLightHex,
    waterDarkHex: state.waterDarkHex,
  };
}

export interface HydroWidgetTimelineEntry {
  date: Date;
  props: HydroWidgetProps;
}

/** How many reminder entries go into the iOS timeline; WidgetKit only needs the near future. */
const MAX_TIMELINE_REMINDERS = 24;

/**
 * iOS timeline, so the widget stays right while the app is closed:
 * - now;
 * - one entry at each upcoming reminder, pointing at the reminder after it;
 * - one entry when the logical day rolls over, with the day's water back at zero.
 * `reminderDates` must be sorted and in the future.
 */
export function buildHydroWidgetTimeline(
  state: HydroWidgetState,
  reminderDates: Date[],
  rolloverAt: Date,
  labels: HydroWidgetLabels,
  now: Date = new Date(),
): HydroWidgetTimelineEntry[] {
  const fresh: HydroWidgetState = { ...state, consumedMl: 0, goalMl: state.baseGoalMl };
  const upcoming = reminderDates.filter((d) => d.getTime() > now.getTime()).slice(0, MAX_TIMELINE_REMINDERS);
  const stateAt = (d: Date) => (d.getTime() >= rolloverAt.getTime() ? fresh : state);
  const nextAfter = (d: Date) => upcoming.find((r) => r.getTime() > d.getTime()) ?? null;

  const entries: HydroWidgetTimelineEntry[] = [
    { date: now, props: buildHydroWidgetProps(state, upcoming[0] ?? null, labels) },
  ];
  const points = [...upcoming, rolloverAt]
    .filter((d) => d.getTime() > now.getTime())
    .sort((a, b) => a.getTime() - b.getTime());
  for (const d of points) {
    const s = stateAt(d);
    entries.push({ date: d, props: buildHydroWidgetProps(s, nextAfter(d), labels) });
  }
  return entries;
}

/** The next moment the logical day starts over (`RN-014`), strictly after `now`. */
export function nextRolloverDate(rolloverMinute: number, now: Date = new Date()): Date {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), Math.floor(rolloverMinute / 60), rolloverMinute % 60, 0, 0);
  if (d.getTime() <= now.getTime()) d.setDate(d.getDate() + 1);
  return d;
}
