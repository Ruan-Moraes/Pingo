import type { HydroWidgetProps } from './props';

/** Shown before the app has pushed real data (first install, before the first launch). */
export const EMPTY_HYDRO_WIDGET_PROPS: HydroWidgetProps = {
  progress: 0,
  percentLabel: '0%',
  amountLabel: '—',
  title: 'Pingo',
  nextLabel: '',
  streakLabel: '',
  goalMet: false,
  waterLightHex: '#0E7C9A',
  waterDarkHex: '#2CC6E8',
  consumedLabel: '—',
  goalLabel: '',
  remainingLabel: '',
  reminderLine: '',
  streakShortLabel: '',
};
