import { Platform } from 'react-native';
import { i18n } from '@/shared/i18n';
import type HydroWidgetStub from './HydroWidget';
import {
  buildHydroWidgetProps,
  buildHydroWidgetTimeline,
  type HydroWidgetLabels,
  type HydroWidgetState,
} from './props';

function labels(): HydroWidgetLabels {
  const t = i18n.t.bind(i18n);
  return {
    title: t('widget.title'),
    nextReminder: (time) => t('widget.nextReminder', { time }),
    goalMet: t('widget.goalMet'),
    paused: t('widget.paused'),
    off: t('widget.off'),
    noMoreToday: t('widget.noMoreToday'),
    streak: (days) => (days > 0 ? t('widget.streak', { count: days }) : ''),
    remaining: (volume) => t('widget.remaining', { volume }),
    ofGoal: (goal) => t('widget.ofGoal', { goal }),
    pausedShort: t('widget.pausedShort'),
    offShort: t('widget.offShort'),
    noMoreTodayShort: t('widget.noMoreTodayShort'),
    streakShort: (days) => (days > 0 ? t('widget.streakShort', { count: days }) : ''),
  };
}

type WidgetHandle = Pick<typeof HydroWidgetStub, 'updateSnapshot' | 'updateTimeline'>;

let widgetHandles: WidgetHandle[] | undefined;

/**
 * Loaded on first use: the native module is missing in Expo Go and in Jest. Android has two widgets
 * (2×2 `HydroWidget` and 1×1 `HydroWidgetCompact`); iOS has one with several sizes.
 */
function getWidgets(): WidgetHandle[] {
  if (widgetHandles !== undefined) return widgetHandles;
  const load = (load: () => { default: WidgetHandle }): WidgetHandle | null => {
    try {
      return load().default;
    } catch {
      return null;
    }
  };
  /* eslint-disable @typescript-eslint/no-require-imports */
  widgetHandles = [
    load(() => require('./HydroWidget')),
    Platform.OS === 'android' ? load(() => require('./HydroWidgetCompact')) : null,
  ].filter((w): w is WidgetHandle => w != null);
  /* eslint-enable @typescript-eslint/no-require-imports */
  return widgetHandles;
}

let pending: ReturnType<typeof setTimeout> | null = null;
let latest: { state: HydroWidgetState; reminderDates: Date[]; rolloverAt: Date } | null = null;

function push(): void {
  pending = null;
  if (!latest) return;
  const { state, reminderDates, rolloverAt } = latest;
  for (const widget of getWidgets()) {
    try {
      if (Platform.OS === 'ios') {
        // On iOS `updateSnapshot` replaces the timeline anyway, so send the full one.
        widget.updateTimeline(buildHydroWidgetTimeline(state, reminderDates, rolloverAt, labels()));
      } else {
        widget.updateSnapshot(buildHydroWidgetProps(state, reminderDates[0] ?? null, labels()));
      }
    } catch {
      // No widget target in this build (Expo Go, web)
    }
  }
}

/**
 * Redraws the widgets with the last state pushed. On Android the widget colors are fixed when it renders
 * (light or dark palette of the device), so the app calls this when the system theme changes.
 */
export function redrawHydroWidgets(): void {
  if (Platform.OS !== 'android' || !latest) return;
  if (pending) clearTimeout(pending);
  pending = setTimeout(push, 300);
}

/**
 * Pushes today's water state to the home-screen widget. Debounced, because a burst of water logs
 * would otherwise reload the widget several times in a row.
 */
export function syncHydroWidget(
  state: HydroWidgetState,
  reminderDates: Date[],
  rolloverAt: Date,
  options: { immediate?: boolean } = {},
): void {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return;
  latest = { state, reminderDates, rolloverAt };
  if (pending) clearTimeout(pending);
  if (options.immediate) push();
  else pending = setTimeout(push, 800);
}
