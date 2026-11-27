import React, { useEffect, useRef } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  FadeIn,
  FadeOut,
  LinearTransition,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

/**
 * Motion primitives. Everything here runs on the UI thread (reanimated), stays short (< 250 ms),
 * and turns off with the system "reduce motion" setting.
 */

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const PRESS_IN = { damping: 20, stiffness: 420, mass: 0.6 };
const PRESS_OUT = { damping: 14, stiffness: 300, mass: 0.6 };

/**
 * Pressable that shrinks slightly while pressed (spring), with a light dim. `style` is static
 * (no `({ pressed })` function): the pressed feedback is the animation itself.
 */
export function PressScale({
  style,
  scaleTo = 0.97,
  dimTo = 0.9,
  onPressIn,
  onPressOut,
  disabled,
  ...rest
}: Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle>; scaleTo?: number; dimTo?: number }) {
  const reduce = useReducedMotion();
  const s = useSharedValue(1);
  const o = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.get() }], opacity: o.get() }));
  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onPressIn={(e) => {
        if (!reduce) s.set(withSpring(scaleTo, PRESS_IN));
        o.set(withTiming(dimTo, { duration: 80 }));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        s.set(withSpring(1, PRESS_OUT));
        o.set(withTiming(1, { duration: 140 }));
        onPressOut?.(e);
      }}
      style={[style, anim]}
    />
  );
}

/**
 * Animated list item: fades in when added, fades out when removed, and slides when its neighbours change.
 * Forwards the `_index` that `Group` gives its rows, so separators keep working.
 */
export function ListItem({ children, _index }: { children: React.ReactElement<{ _index?: number }>; _index?: number }) {
  const reduce = useReducedMotion();
  if (reduce) return React.cloneElement(children, { _index });
  return (
    <Animated.View entering={FadeIn.duration(220)} exiting={FadeOut.duration(160)} layout={LinearTransition.duration(220)}>
      {React.cloneElement(children, { _index })}
    </Animated.View>
  );
}

/**
 * Short "pop" (scale up and back, ~260 ms) when `trigger` changes after the first render — e.g. the ml total
 * when water is logged. Grows from the left edge so left-aligned text doesn't shift sideways.
 */
export function Pop({ trigger, children, style }: { trigger: string | number; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const reduce = useReducedMotion();
  const s = useSharedValue(1);
  const prev = useRef(trigger);
  useEffect(() => {
    if (prev.current === trigger) return;
    prev.current = trigger;
    if (reduce) return;
    s.set(withSequence(withTiming(1.07, { duration: 110 }), withSpring(1, { damping: 12, stiffness: 260 })));
  }, [trigger, reduce, s]);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.get() }] }));
  return <Animated.View style={[{ transformOrigin: 'left center' }, style, anim]}>{children}</Animated.View>;
}

