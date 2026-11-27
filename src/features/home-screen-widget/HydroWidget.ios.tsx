import { Gauge, HStack, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  containerBackground,
  font,
  foregroundStyle,
  gaugeStyle,
  lineLimit,
  minimumScaleFactor,
  monospacedDigit,
  scaleEffect,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import { EMPTY_HYDRO_WIDGET_PROPS } from './emptyProps';
import type { HydroWidgetProps } from './props';

/**
 * iOS home-screen and lock-screen widget: today's water ring and the next reminder.
 * Small: ring + amount. Medium: ring + next reminder + streak. Lock screen: ring only.
 *
 * Runs in the isolated widget runtime: only props, `@expo/ui/swift-ui` globals and plain JS here.
 */
const HydroWidget = (props: HydroWidgetProps, environment: WidgetEnvironment) => {
  'widget';
  const dark = environment.colorScheme === 'dark';
  const water = dark ? props.waterDarkHex : props.waterLightHex;
  const bg = dark ? '#151A21' : '#FFFFFF';
  const secondary = { type: 'hierarchical', style: 'secondary' } as const;

  const ring = (scale: number) => (
    <Gauge
      value={props.progress}
      min={0}
      max={1}
      currentValueLabel={<Text modifiers={[monospacedDigit()]}>{props.percentLabel}</Text>}
      modifiers={[gaugeStyle('circularCapacity'), tint(water), scaleEffect(scale)]}
    />
  );

  if (environment.widgetFamily === 'accessoryCircular') {
    return <VStack modifiers={[containerBackground('clear', 'widget')]}>{ring(1)}</VStack>;
  }

  if (environment.widgetFamily === 'systemMedium') {
    return (
      <HStack spacing={18} modifiers={[containerBackground(bg, 'widget')]}>
        <VStack>{ring(1.7)}</VStack>
        <VStack alignment="leading" spacing={6}>
          <Text modifiers={[font({ textStyle: 'caption' }), foregroundStyle(secondary)]}>{props.title}</Text>
          <Text modifiers={[font({ size: 20, weight: 'bold', design: 'rounded' }), monospacedDigit(), lineLimit(1), minimumScaleFactor(0.7)]}>
            {props.amountLabel}
          </Text>
          <Text modifiers={[font({ textStyle: 'footnote' }), foregroundStyle(props.goalMet ? water : secondary), lineLimit(1)]}>
            {props.nextLabel}
          </Text>
          {props.streakLabel ? (
            <Text modifiers={[font({ textStyle: 'caption' }), foregroundStyle(secondary), lineLimit(1)]}>{props.streakLabel}</Text>
          ) : null}
        </VStack>
        <Spacer />
      </HStack>
    );
  }

  return (
    <VStack spacing={10} modifiers={[containerBackground(bg, 'widget')]}>
      {ring(1.6)}
      <Spacer />
      <Text modifiers={[font({ size: 15, weight: 'semibold', design: 'rounded' }), monospacedDigit(), lineLimit(1), minimumScaleFactor(0.7)]}>
        {props.amountLabel}
      </Text>
    </VStack>
  );
};

export default createWidget<HydroWidgetProps>('HydroWidget', HydroWidget, EMPTY_HYDRO_WIDGET_PROPS);
