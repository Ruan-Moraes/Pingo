import React, { useEffect, useRef } from 'react';
import { PixelRatio, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/**
 * Progress ring (prototype `C.ring`): round caps, starts at 12 o'clock, animates 350 ms. With `glideMs` it
 * glides linearly to each new value instead (e.g. 1000 for a timer that ticks once a second), so it moves
 * steadily rather than in steps; going backwards (a new phase) always takes the short eased animation.
 */
export function Ring({
  progress,
  size,
  stroke,
  color,
  track,
  children,
  accessibilityLabel,
  glideMs,
}: {
  progress: number;
  size: number;
  stroke: number;
  color: string;
  track: string;
  children?: React.ReactNode;
  accessibilityLabel?: string;
  glideMs?: number;
}) {
  const reduce = useReducedMotion();
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const p = useSharedValue(Math.max(0, Math.min(1, progress)));
  useEffect(() => {
    const target = Math.max(0, Math.min(1, progress));
    if (reduce) {
      p.value = target;
    } else if (glideMs && target >= p.value) {
      p.value = withTiming(target, { duration: glideMs, easing: Easing.linear });
    } else {
      p.value = withTiming(target, { duration: 350, easing: Easing.out(Easing.cubic) });
    }
  }, [progress, p, reduce, glideMs]);
  const animatedProps = useAnimatedProps(() => ({ strokeDashoffset: circ * (1 - p.value) }));
  return (
    <View
      style={{ width: size, height: size }}
      accessible={!!accessibilityLabel}
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(Math.max(0, Math.min(1, progress)) * 100) }}
    >
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${circ} ${circ}`}
          animatedProps={animatedProps}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
        {children}
      </View>
    </View>
  );
}

/**
 * Thin linear progress bar (4 px). Drawn with a UI-thread `scaleX` instead of a % width, so it never forces a
 * layout pass; `smoothMs` glides to each new value (e.g. 1000 for a value that updates once per second).
 *
 * The glide only runs when the step is visible (≥ 1 physical pixel). A glide redraws the screen on every
 * vsync, so on long workouts — where the total bar moves well under a pixel per second — it cost ~95% of
 * the player's frames for no visible motion. Smaller steps are applied directly.
 */
const MIN_VISIBLE_STEP_PX = 1;

export function Bar({ progress, color, track, height = 4, smoothMs = 0 }: { progress: number; color: string; track: string; height?: number; smoothMs?: number }) {
  const reduce = useReducedMotion();
  const target = Math.max(0, Math.min(1, progress));
  const p = useSharedValue(target);
  // The bar is never wider than the window, so the window width is a safe upper bound for the step size:
  // when in doubt it glides (previous behavior). Avoids measuring the bar with `onLayout`.
  const { width: windowDp } = useWindowDimensions();
  const prevTarget = useRef(target);
  useEffect(() => {
    const stepPx = Math.abs(target - prevTarget.current) * windowDp * PixelRatio.get();
    prevTarget.current = target;
    const visible = stepPx >= MIN_VISIBLE_STEP_PX;
    p.value = smoothMs > 0 && !reduce && visible ? withTiming(target, { duration: smoothMs, easing: Easing.linear }) : target;
  }, [target, smoothMs, reduce, p, windowDp]);
  const fill = useAnimatedStyle(() => ({ transform: [{ scaleX: p.value }] }));
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: track, overflow: 'hidden' }}>
      <Animated.View style={[{ height: '100%', width: '100%', backgroundColor: color, transformOrigin: 'left' }, fill]} />
    </View>
  );
}
