import { HStack, Image, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  activityBackgroundTint,
  bold,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  monospacedDigit,
  padding,
} from '@expo/ui/swift-ui/modifiers';
import { createLiveActivity, type LiveActivityEnvironment } from 'expo-widgets';
import type { ComponentProps } from 'react';

type SFSymbol = NonNullable<ComponentProps<typeof Image>['systemName']>;

/** JSON-safe: dates travel as epoch milliseconds. Every string arrives translated. */
export interface WorkoutActivityProps {
  workoutName: string;
  phaseLabel: string;
  setLabel: string | null;
  nextLabel: string | null;
  colorHex: string;
  symbol: string;
  paused: boolean;
  stepStartedAtMs: number | null;
  stepEndsAtMs: number | null;
  stepRemainingLabel: string;
  pausedLabel: string;
}

/**
 * iOS Live Activity for a running workout (`RF-TRN-017`): lock screen banner and Dynamic Island.
 * The countdown is a native SwiftUI timer, so it keeps ticking even if the app is suspended.
 *
 * Runs in the isolated widget runtime: only props, `@expo/ui/swift-ui` globals and plain JS are
 * available here. No imports or module values may be referenced inside the function.
 */
const WorkoutActivity = (props: WorkoutActivityProps, environment: LiveActivityEnvironment) => {
  'widget';
  const dim = environment.isStale === true;
  const symbol = props.symbol as SFSymbol;

  const timer = (size: number) =>
    props.stepStartedAtMs != null && props.stepEndsAtMs != null && !props.paused ? (
      <Text
        timerInterval={{ lower: new Date(props.stepStartedAtMs), upper: new Date(props.stepEndsAtMs) }}
        countsDown
        modifiers={[font({ size, weight: 'bold', design: 'rounded' }), monospacedDigit()]}
      />
    ) : (
      <Text modifiers={[font({ size, weight: 'bold', design: 'rounded' }), monospacedDigit()]}>
        {props.stepRemainingLabel}
      </Text>
    );

  const phaseLine = props.setLabel ? `${props.phaseLabel} · ${props.setLabel}` : props.phaseLabel;
  const subLine = props.paused ? props.pausedLabel : props.nextLabel;

  return {
    banner: (
      <HStack spacing={14} modifiers={[padding({ all: 16 })]}>
        <Image systemName={symbol} modifiers={[font({ size: 28 }), foregroundStyle(props.colorHex)]} />
        <VStack alignment="leading" spacing={2}>
          <Text modifiers={[font({ textStyle: 'caption' }), foregroundStyle({ type: 'hierarchical', style: 'secondary' }), lineLimit(1)]}>
            {props.workoutName}
          </Text>
          <Text modifiers={[font({ textStyle: 'headline' }), bold(), foregroundStyle(props.colorHex), lineLimit(1)]}>
            {phaseLine}
          </Text>
          {subLine ? (
            <Text modifiers={[font({ textStyle: 'footnote' }), foregroundStyle({ type: 'hierarchical', style: 'secondary' }), lineLimit(1)]}>
              {subLine}
            </Text>
          ) : null}
        </VStack>
        <Spacer />
        {timer(34)}
      </HStack>
    ),
    compactLeading: <Image systemName={symbol} modifiers={[foregroundStyle(props.colorHex)]} />,
    compactTrailing: (
      <VStack modifiers={[frame({ maxWidth: 56 })]}>{timer(15)}</VStack>
    ),
    minimal: <Image systemName={symbol} modifiers={[foregroundStyle(props.colorHex)]} />,
    expandedLeading: (
      <HStack spacing={6} modifiers={[padding({ leading: 4 })]}>
        <Image systemName={symbol} modifiers={[foregroundStyle(props.colorHex)]} />
        <Text modifiers={[bold(), foregroundStyle(props.colorHex), lineLimit(1)]}>{props.phaseLabel}</Text>
      </HStack>
    ),
    expandedTrailing: <VStack modifiers={[padding({ trailing: 4 })]}>{timer(22)}</VStack>,
    expandedBottom: (
      <HStack modifiers={[padding({ horizontal: 4 })]}>
        <Text modifiers={[font({ textStyle: 'footnote' }), foregroundStyle({ type: 'hierarchical', style: dim ? 'tertiary' : 'secondary' }), lineLimit(1)]}>
          {props.setLabel ? `${props.setLabel}${subLine ? ` · ${subLine}` : ''}` : subLine ?? props.workoutName}
        </Text>
        <Spacer />
      </HStack>
    ),
    bannerSmall: (
      <HStack spacing={8} modifiers={[padding({ all: 8 }), activityBackgroundTint(null)]}>
        <Text modifiers={[bold(), foregroundStyle(props.colorHex), lineLimit(1)]}>{props.phaseLabel}</Text>
        <Spacer />
        {timer(17)}
      </HStack>
    ),
  };
};

export default createLiveActivity<WorkoutActivityProps>('WorkoutActivity', WorkoutActivity);
