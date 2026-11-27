import type { HydroWidgetProps } from './props';

/** Web and tests: no home-screen widgets. Same shape as the native `Widget` the platform files export. */
const HydroWidget = {
  updateSnapshot(_props: HydroWidgetProps): void {},
  updateTimeline(_entries: { date: Date; props: HydroWidgetProps }[]): void {},
};

export default HydroWidget;
