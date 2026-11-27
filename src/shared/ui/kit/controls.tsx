import { Minus, Plus, type LucideIcon } from '@/shared/ui/icons';
import React, { useContext, useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { font, radius, tabular } from '@/shared/theme/scale';
import { useTheme } from '@/shared/theme/ThemeContext';
import { withAlpha } from '@/shared/theme/tokens';
import { SurfaceContext } from './layout';
import { PressScale } from './motion';
import { Txt } from './Txt';

/* ---------- Button ---------- */
export type ButtonKind = 'primary' | 'tonal' | 'plain' | 'danger' | 'dangerSolid' | 'neutral';

export function Button({
  label,
  onPress,
  kind = 'primary',
  size = 'md',
  icon: Icon,
  block,
  disabled,
  testID,
  accessibilityLabel,
  color,
  style,
}: {
  label: string;
  onPress?: () => void;
  kind?: ButtonKind;
  size?: 'sm' | 'md';
  icon?: LucideIcon;
  block?: boolean;
  disabled?: boolean;
  testID?: string;
  accessibilityLabel?: string;
  /** Overrides the accent (e.g. water-colored actions). */
  color?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { tokens } = useTheme();
  const c = tokens.c;
  const accent = color ?? c.accent;
  const onAccent = color ? (color === c.water ? c.onWater : '#FFFFFF') : c.onAccent;
  const map: Record<ButtonKind, { bg: string; fg: string }> = {
    primary: { bg: accent, fg: onAccent },
    tonal: { bg: color ? withAlpha(color, tokens.scheme === 'dark' ? 0.2 : 0.12) : c.accentSoft, fg: accent },
    plain: { bg: 'transparent', fg: accent },
    danger: { bg: c.dangerSoft, fg: c.danger },
    dangerSolid: { bg: c.danger, fg: '#FFFFFF' },
    neutral: { bg: c.sunken, fg: c.text },
  };
  const { bg, fg } = map[kind];
  const sm = size === 'sm';
  return (
    <PressScale
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!disabled }}
      testID={testID}
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          minHeight: sm ? 36 : 48,
          paddingHorizontal: kind === 'plain' ? 8 : sm ? 14 : 20,
          paddingVertical: sm ? 6 : 8,
          borderRadius: radius.m,
          backgroundColor: bg,
          alignSelf: block ? 'stretch' : 'auto',
          flexShrink: block ? 1 : 0,
          opacity: disabled ? 0.45 : 1,
        },
        style,
      ]}
    >
      {Icon ? <Icon size={18} color={fg} strokeWidth={2} /> : null}
      <Txt variant={sm ? 'calloutStrong' : 'headline'} style={{ color: fg, flexShrink: 1 }}>
        {label}
      </Txt>
    </PressScale>
  );
}

/* ---------- Toggle ---------- */
export function Toggle({
  value,
  onChange,
  label,
  testID,
  disabled,
}: {
  value: boolean;
  onChange: (v: boolean) => void;
  label: string;
  testID?: string;
  disabled?: boolean;
}) {
  const { tokens } = useTheme();
  const x = useSharedValue(value ? 20 : 0);
  useEffect(() => {
    x.value = withTiming(value ? 20 : 0, { duration: 200 });
  }, [value, x]);
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <Pressable
      onPress={() => onChange(!value)}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled: !!disabled }}
      hitSlop={6}
      testID={testID}
      style={{
        width: 51,
        height: 31,
        borderRadius: 999,
        backgroundColor: value ? tokens.c.accent : tokens.c.line,
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <Animated.View style={[styles.knob, knob]} />
    </Pressable>
  );
}

/* ---------- Segmented ---------- */
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  unit,
  testIDPrefix,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  /** Spoken unit for screen readers ("30 minutos"). */
  unit?: string;
  testIDPrefix?: string;
}) {
  const { tokens } = useTheme();
  const c = tokens.c;
  const inSheet = useContext(SurfaceContext) === 'sheet';
  const reduce = useReducedMotion();
  const [w, setW] = useState(0);
  const n = Math.max(1, options.length);
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  // One indicator slides under the options (spring) instead of each option swapping its own background.
  const PAD = 2;
  const GAP = 2;
  const segW = w > 0 ? (w - PAD * 2 - GAP * (n - 1)) / n : 0;
  const x = useSharedValue(idx * (segW + GAP));
  useEffect(() => {
    const to = idx * (segW + GAP);
    x.set(reduce || segW === 0 ? to : withSpring(to, { damping: 22, stiffness: 260, mass: 0.7 }));
  }, [idx, segW, reduce, x]);
  const indicator = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  const hasValue = options.some((o) => o.value === value);
  return (
    <View
      accessibilityRole="radiogroup"
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      style={{ flexDirection: 'row', backgroundColor: inSheet ? c.canvas : c.sunken, borderRadius: radius.m, padding: PAD, gap: GAP }}
    >
      {segW > 0 && hasValue ? (
        <Animated.View
          pointerEvents="none"
          style={[{ position: 'absolute', top: PAD, bottom: PAD, left: PAD, width: segW, borderRadius: radius.s, backgroundColor: c.surface }, styles.segShadow, indicator]}
        />
      ) : null}
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            onPress={() => onChange(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={unit ? `${o.label} ${unit}` : o.label}
            testID={testIDPrefix ? `${testIDPrefix}-${o.value}` : undefined}
            style={[
              { flex: 1, borderRadius: radius.s, paddingVertical: 7, paddingHorizontal: 6, alignItems: 'center' },
              // Before the first layout there is no indicator yet: draw the selected background in place.
              on && segW === 0 && [{ backgroundColor: c.surface }, styles.segShadow],
            ]}
          >
            <Txt variant="footnote" style={{ fontWeight: on ? '600' : '500', color: on ? c.text : c.text2 }}>
              {o.label}
            </Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ---------- Stepper ---------- */
export function Stepper({
  value,
  onChange,
  step = 1,
  min = -Infinity,
  max = Infinity,
  format,
  label,
  testID,
}: {
  value: number;
  onChange: (v: number) => void;
  step?: number;
  min?: number;
  max?: number;
  format?: (v: number) => string;
  label: string;
  testID?: string;
}) {
  const { tokens } = useTheme();
  const c = tokens.c;
  const inSheet = useContext(SurfaceContext) === 'sheet';
  const set = (v: number) => onChange(Math.max(min, Math.min(max, v)));
  const btn = (dir: -1 | 1) => (
    <Pressable
      onPress={() => set(value + dir * step)}
      disabled={dir < 0 ? value <= min : value >= max}
      accessibilityRole="button"
      accessibilityLabel={`${dir < 0 ? '−' : '+'} ${label}`}
      testID={testID ? `${testID}-${dir < 0 ? 'dec' : 'inc'}` : undefined}
      style={({ pressed }) => ({
        width: 40,
        height: 38,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: (dir < 0 ? value <= min : value >= max) ? 0.35 : pressed ? 0.6 : 1,
      })}
    >
      {dir < 0 ? <Minus size={18} color={c.accent} strokeWidth={2} /> : <Plus size={18} color={c.accent} strokeWidth={2} />}
    </Pressable>
  );
  return (
    <View
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: format ? format(value) : String(value) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => set(value + (e.nativeEvent.actionName === 'increment' ? step : -step))}
      style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: inSheet ? c.canvas : c.sunken, borderRadius: radius.m }}
    >
      {btn(-1)}
      <Txt variant="calloutStrong" num style={{ minWidth: 58, textAlign: 'center' }}>
        {format ? format(value) : String(value)}
      </Txt>
      {btn(1)}
    </View>
  );
}

/* ---------- Chip / Pill ---------- */
export function Chip({
  label,
  selected,
  onPress,
  testID,
  icon: Icon,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  testID?: string;
  icon?: LucideIcon;
}) {
  const { tokens } = useTheme();
  const c = tokens.c;
  const fg = selected ? c.onAccent : c.text;
  return (
    <PressScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      testID={testID}
      scaleTo={0.95}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        borderRadius: 999,
        paddingVertical: 7,
        paddingHorizontal: 13,
        backgroundColor: selected ? c.accent : c.sunken,
      }}
    >
      {Icon ? <Icon size={15} color={fg} strokeWidth={2} /> : null}
      <Txt variant="callout" style={{ fontWeight: '500', color: fg }}>
        {label}
      </Txt>
    </PressScale>
  );
}

export function Pill({
  label,
  bg,
  fg,
  icon: Icon,
  style,
}: {
  label: string;
  bg: string;
  fg: string;
  icon?: LucideIcon;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      style={[
        { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 3, paddingHorizontal: 9, borderRadius: 999, backgroundColor: bg },
        style,
      ]}
    >
      {Icon ? <Icon size={12} color={fg} strokeWidth={2.2} /> : null}
      <Txt variant="caption" num style={{ fontWeight: '600', color: fg }}>
        {label}
      </Txt>
    </View>
  );
}

/* ---------- Field ---------- */
export function Field({ label, style, ...input }: TextInputProps & { label?: string }) {
  const { tokens } = useTheme();
  const c = tokens.c;
  return (
    <View style={{ gap: 6, marginBottom: 14 }}>
      {label ? (
        <Txt variant="footnote" tone="secondary" style={{ fontWeight: '500' }}>
          {label}
        </Txt>
      ) : null}
      <TextInput
        placeholderTextColor={c.text3}
        accessibilityLabel={label}
        {...input}
        style={[
          {
            height: 46,
            borderRadius: radius.m,
            borderWidth: 1,
            borderColor: c.line,
            backgroundColor: c.canvas,
            color: c.text,
            paddingHorizontal: 12,
            fontSize: font.body,
          },
          input.keyboardType === 'numeric' || input.keyboardType === 'number-pad' ? tabular : null,
          style,
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  knob: {
    position: 'absolute',
    top: 2,
    left: 2,
    width: 27,
    height: 27,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  segShadow: {
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
});
