import { Box, CircularProgressIndicator, Column, Row, Spacer, Text } from '@expo/ui/jetpack-compose';
import { background, cornerRadius, fillMaxSize, paddingAll, size, width } from '@expo/ui/jetpack-compose/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import { EMPTY_HYDRO_WIDGET_PROPS } from './emptyProps';
import type { HydroWidgetProps } from './props';

/**
 * Android home-screen widget: today's water ring and the next reminder. 2×2 shows the ring and the
 * amount; stretched wider, it adds the next reminder and the streak.
 *
 * Runs in the isolated widget runtime: only props, `@expo/ui/jetpack-compose` globals and plain JS here.
 */
const HydroWidget = (props: HydroWidgetProps, environment: WidgetEnvironment) => {
  'widget';
  const dark = environment.colorScheme === 'dark';
  const water = dark ? props.waterDarkHex : props.waterLightHex;
  const bg = dark ? '#151A21' : '#FFFFFF';
  const fg = dark ? '#EEF1F5' : '#101722';
  const muted = dark ? '#9AA4B2' : '#5B6676';
  const track = dark ? '#2A313B' : '#E6EAF0';

  return (
    <Row
      verticalAlignment="center"
      modifiers={[fillMaxSize(), background(bg), cornerRadius(22), paddingAll(14)]}
    >
      <Box contentAlignment="center" modifiers={[size(72, 72)]}>
        <CircularProgressIndicator progress={props.progress} color={water} trackColor={track} modifiers={[size(72, 72)]} />
        <Text color={fg} style={{ fontSize: 15, fontWeight: 'bold' }}>{props.percentLabel}</Text>
      </Box>
      <Spacer modifiers={[width(12)]} />
      <Column>
        <Text color={muted} maxLines={1} style={{ fontSize: 12 }}>{props.title}</Text>
        <Text color={fg} maxLines={1} style={{ fontSize: 16, fontWeight: 'bold' }}>{props.amountLabel}</Text>
        <Text color={props.goalMet ? water : muted} maxLines={1} style={{ fontSize: 12 }}>{props.nextLabel}</Text>
        {props.streakLabel ? (
          <Text color={muted} maxLines={1} style={{ fontSize: 12 }}>{props.streakLabel}</Text>
        ) : null}
      </Column>
    </Row>
  );
};

export default createWidget<HydroWidgetProps>('HydroWidget', HydroWidget, EMPTY_HYDRO_WIDGET_PROPS);
