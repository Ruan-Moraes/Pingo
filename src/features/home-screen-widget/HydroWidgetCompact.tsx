import type { HydroWidgetProps } from './props';

/** iOS, web and tests: the 1×1 widget exists only on Android (iOS uses the sizes of `HydroWidget`). */
const HydroWidgetCompact = {
  updateSnapshot(_props: HydroWidgetProps): void {},
  updateTimeline(_entries: { date: Date; props: HydroWidgetProps }[]): void {},
};

export default HydroWidgetCompact;
