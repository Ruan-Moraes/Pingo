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
  };
}

type WidgetHandle = Pick<typeof HydroWidgetStub, 'updateSnapshot' | 'updateTimeline'>;

let widgetHandle: WidgetHandle | null | undefined;

/** Loaded on first use: the native module is missing in Expo Go and in Jest. */
function getWidget(): WidgetHandle | null {
  if (widgetHandle !== undefined) return widgetHandle;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    widgetHandle = (require('./HydroWidget') as { default: WidgetHandle }).default;
  } catch {
    widgetHandle = null;
  }
  return widgetHandle;
}

let pending: ReturnType<typeof setTimeout> | null = null;
let latest: { state: HydroWidgetState; reminderDates: Date[]; rolloverAt: Date } | null = null;

function push(): void {
  pending = null;
  if (!latest) return;
  const { state, reminderDates, rolloverAt } = latest;
  const HydroWidget = getWidget();
  if (!HydroWidget) return;
  try {
    if (Platform.OS === 'ios') {
      // On iOS `updateSnapshot` replaces the timeline anyway, so send the full one.
      HydroWidget.updateTimeline(buildHydroWidgetTimeline(state, reminderDates, rolloverAt, labels()));
    } else {
      HydroWidget.updateSnapshot(buildHydroWidgetProps(state, reminderDates[0] ?? null, labels()));
    }
  } catch {
    // No widget target in this build (Expo Go, web)
  }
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
