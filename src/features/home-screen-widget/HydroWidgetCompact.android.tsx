import { Box, CircularProgressIndicator, Column, Text, getMaterialColors } from '@expo/ui/jetpack-compose';
import { background, cornerRadius, fillMaxSize, size } from '@expo/ui/jetpack-compose/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import { EMPTY_HYDRO_WIDGET_PROPS } from './emptyProps';
import type { HydroWidgetProps } from './props';

/**
 * Android 1×1 widget: today's ring with a drop, the percentage and the amount drunk.
 * Colors follow the device theme (Material You, light/dark). The determinate ring is always 32 dp
 * (fixed by the native renderer), so the numbers sit under it instead of inside.
 *
 * Runs in the isolated widget runtime: only props, `@expo/ui/jetpack-compose` and plain JS here.
 */
const HydroWidgetCompact = (props: HydroWidgetProps, environment: WidgetEnvironment) => {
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
  const RING = 32;

  return (
    <Box contentAlignment="center" modifiers={[fillMaxSize(), background(p.bg), cornerRadius(20)]}>
      <Column horizontalAlignment="center">
        <Box contentAlignment="center" modifiers={[size(RING, RING)]}>
          <CircularProgressIndicator progress={props.progress} color={p.accent} trackColor={p.track} />
          <Text maxLines={1} style={{ fontSize: 12 }}>
            💧
          </Text>
        </Box>
        <Text color={p.fg} maxLines={1} style={{ fontSize: 16, fontWeight: '700' }}>
          {props.percentLabel}
        </Text>
        <Text color={p.muted} maxLines={1} style={{ fontSize: 10 }}>
          {props.consumedLabel}
        </Text>
      </Column>
    </Box>
  );
};

export default createWidget<HydroWidgetProps>('HydroWidgetCompact', HydroWidgetCompact, EMPTY_HYDRO_WIDGET_PROPS);
