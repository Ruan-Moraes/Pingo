import { CircularProgressIndicator, Column, LinearProgressIndicator, Row, Spacer, Text, getMaterialColors } from '@expo/ui/jetpack-compose';
import { background, cornerRadius, fillMaxSize, fillMaxWidth, height, paddingAll, width } from '@expo/ui/jetpack-compose/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import { EMPTY_HYDRO_WIDGET_PROPS } from './emptyProps';
import type { HydroWidgetProps } from './props';

/**
 * Android 2×2 widget: header (ring + percentage + title), the amount drunk in large type with the goal,
 * a wide progress bar, what is left, and the next reminder and streak.
 * Colors follow the device theme (Material You, light/dark).
 *
 * The determinate ring is always 32 dp (the native renderer puts `size(32.dp)` before our modifiers, and the
 * first size wins in Glance), so it is used as a small header icon and the bar carries the progress.
 *
 * Runs in the isolated widget runtime: only props, `@expo/ui/jetpack-compose` and plain JS here.
 */
const HydroWidget = (props: HydroWidgetProps, environment: WidgetEnvironment) => {
  'widget';
  // Device theme: the Material You palette (from the wallpaper, Android 12+) in its light or dark version.
  // Inlined on purpose: the widget runtime only sees this function and the `@expo/ui` globals, not local helpers.
  const dark = environment.colorScheme === 'dark';
  let p = dark
    ? { bg: '#151A21', fg: '#EEF1F5', muted: '#A2ACB9', accent: props.waterDarkHex, track: '#2A313B' }
    : { bg: '#FFFFFF', fg: '#101722', muted: '#5B6676', accent: props.waterLightHex, track: '#DCE3EA' };
  try {
    const m = getMaterialColors({ scheme: dark ? 'dark' : 'light' });
    p = { bg: m.surfaceContainer, fg: m.onSurface, muted: m.onSurfaceVariant, accent: m.primary, track: m.secondaryContainer };
  } catch {
    // No device palette: keep the app's colors above.
  }
  return (
    <Column verticalAlignment="center" modifiers={[fillMaxSize(), background(p.bg), cornerRadius(24), paddingAll(14)]}>
      <Row verticalAlignment="center">
        <CircularProgressIndicator progress={props.progress} color={p.accent} trackColor={p.track} />
        <Spacer modifiers={[width(8)]} />
        <Column>
          <Text color={p.fg} maxLines={1} style={{ fontSize: 15, fontWeight: '700' }}>
            {props.percentLabel}
          </Text>
          <Text color={p.muted} maxLines={1} style={{ fontSize: 11, fontWeight: '500' }}>
            {props.title}
          </Text>
        </Column>
      </Row>
      <Spacer modifiers={[height(10)]} />
      <Row verticalAlignment="bottom">
        <Text color={p.fg} maxLines={1} style={{ fontSize: 26, fontWeight: '700' }}>
          {props.consumedLabel}
        </Text>
        <Spacer modifiers={[width(4)]} />
        <Text color={p.muted} maxLines={1} style={{ fontSize: 12 }}>
          {props.goalLabel}
        </Text>
      </Row>
      <Spacer modifiers={[height(8)]} />
      <LinearProgressIndicator progress={props.progress} color={p.accent} trackColor={p.track} modifiers={[fillMaxWidth(), height(8)]} />
      <Spacer modifiers={[height(8)]} />
      <Text color={p.accent} maxLines={1} style={{ fontSize: 13, fontWeight: '700' }}>
        {props.remainingLabel}
      </Text>
      {props.reminderLine || props.streakShortLabel ? (
        <Text color={p.muted} maxLines={1} style={{ fontSize: 12 }}>
          {[props.reminderLine, props.streakShortLabel].filter(Boolean).join('  ·  ')}
        </Text>
      ) : null}
    </Column>
  );
};

export default createWidget<HydroWidgetProps>('HydroWidget', HydroWidget, EMPTY_HYDRO_WIDGET_PROPS);
