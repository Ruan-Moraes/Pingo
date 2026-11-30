import { Minus, Plus, type LucideIcon } from '@/shared/ui/icons';
import React, { useContext, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { i18n } from '@/shared/i18n';
import { entryKeyboard, entrySuffix, entryToText, parseEntry, type StepperEntry } from '@/shared/lib/stepperEntry';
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
  const onAccent = color ? (color === c.water ? c.onWater : color === c.focus ? c.onFocus : '#FFFFFF') : c.onAccent;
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
  const { tokens, scheme } = useTheme();
  const c = tokens.c;
  const dark = scheme === 'dark';
  const inSheet = useContext(SurfaceContext) === 'sheet';
  const reduce = useReducedMotion();
  const [w, setW] = useState(0);
  const n = Math.max(1, options.length);
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  // One indicator slides under the options (spring) instead of each option swapping its own background.
  const PAD = 3;
  const GAP = 2;
  const BORDER = StyleSheet.hairlineWidth;
  const segW = w > 0 ? (w - PAD * 2 - BORDER * 2 - GAP * (n - 1)) / n : 0;
  const x = useSharedValue(idx * (segW + GAP));
  useEffect(() => {
    const to = idx * (segW + GAP);
    x.set(reduce || segW === 0 ? to : withSpring(to, { damping: 22, stiffness: 260, mass: 0.7 }));
  }, [idx, segW, reduce, x]);
  const indicator = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  const hasValue = options.some((o) => o.value === value);
  // The selected pill must read as raised in both themes: white with a soft shadow on light, and a lighter
  // tint than the track (with a hairline) on dark, where `surface` is darker than `sunken` and a shadow is invisible.
  const pill: ViewStyle = dark
    ? { backgroundColor: withAlpha('#FFFFFF', 0.1), borderWidth: BORDER, borderColor: withAlpha('#FFFFFF', 0.14) }
    : { backgroundColor: c.surface, ...styles.segShadow };
  return (
    <View
      accessibilityRole="radiogroup"
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      style={{
        flexDirection: 'row',
        backgroundColor: inSheet ? c.canvas : c.sunken,
        borderRadius: radius.m + 2,
        borderWidth: BORDER,
        borderColor: c.line,
        padding: PAD,
        gap: GAP,
      }}
    >
      {segW > 0 && hasValue ? (
        <Animated.View
          pointerEvents="none"
          style={[{ position: 'absolute', top: PAD, bottom: PAD, left: PAD, width: segW, borderRadius: radius.m - 1 }, pill, indicator]}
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
            hitSlop={{ top: 2, bottom: 2 }}
            style={[
              { flex: 1, minHeight: 36, borderRadius: radius.m - 1, paddingVertical: 8, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
              // Before the first layout there is no indicator yet: draw the selected background in place.
              on && segW === 0 && pill,
            ]}
          >
            <Txt
              variant="footnote"
              style={{ fontWeight: on ? '700' : '500', color: on ? c.accent : c.text2, letterSpacing: on ? 0.1 : 0 }}
            >
              {o.label}
            </Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ---------- Stepper ---------- */
/** "25 min" → ["25", "min"]; values without a trailing unit ("13:00", "4") stay whole. */
function splitUnit(text: string): [string, string] {
  const m = /^(.*\d)\s+([^\d]+)$/.exec(text);
  return m ? [m[1] ?? text, m[2] ?? ''] : [text, ''];
}

const REPEAT_DELAY_MS = 380;
const REPEAT_EVERY_MS = 90;

export function Stepper({
  value,
  onChange,
  step = 1,
  min = -Infinity,
  max = Infinity,
  format,
  label,
  entry,
  size = 'md',
  fill = false,
  color,
  testID,
}: {
  value: number;
  onChange: (v: number) => void;
  step?: number;
  min?: number;
  max?: number;
  format?: (v: number) => string;
  label: string;
  /** How the value can be typed (tap the value). Without it the stepper is buttons-only. */
  entry?: StepperEntry;
  /** `md`: the pill used in rows and sheets (default). `lg`: the same pill, scaled up for one value per screen. */
  size?: 'md' | 'lg';
  /** Stretch the pill to the width of its container (− and + at the ends, value centered). */
  fill?: boolean;
  /** Tint of the buttons and the typed value (defaults to the accent). */
  color?: string;
  testID?: string;
}) {
  const { tokens } = useTheme();
  const c = tokens.c;
  const tint = color ?? c.accent;
  const inSheet = useContext(SurfaceContext) === 'sheet';
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const clamp = (v: number) => Math.max(min, Math.min(max, v));
  const set = (v: number) => onChange(clamp(v));
  const shown = format ? format(value) : String(value);
  const [num, unit] = splitUnit(shown);
  const lg = size === 'lg';

  // Press-and-hold repeats the step; the ref keeps the repeat reading the latest value between renders.
  const live = useRef({ value, set });
  useEffect(() => {
    live.current = { value, set };
  });
  const repeat = useRef<ReturnType<typeof setInterval> | null>(null);
  const stopRepeat = () => {
    if (repeat.current) clearInterval(repeat.current);
    repeat.current = null;
  };
  useEffect(() => stopRepeat, []);
  const startRepeat = (dir: -1 | 1) => {
    stopRepeat();
    repeat.current = setInterval(() => {
      const { value: v, set: s } = live.current;
      const next = clamp(v + dir * step);
      if (next === v) return stopRepeat();
      s(next);
    }, REPEAT_EVERY_MS);
  };

  const startEditing = () => {
    if (!entry) return;
    // Starts empty with the current value as the placeholder: typing replaces it on every platform
    // (iOS ignores `selectTextOnFocus` on auto-focused inputs), and leaving it empty keeps the value.
    setDraft('');
    setEditing(true);
  };
  const commit = () => {
    if (!editing) return;
    setEditing(false);
    if (!entry) return;
    const parsed = parseEntry(entry, draft);
    // Invalid text keeps the previous value; valid text is clamped to the field's limits.
    if (parsed != null) set(parsed);
  };

  const btnSize = lg ? 48 : 32;
  const btn = (dir: -1 | 1) => {
    const off = dir < 0 ? value <= min : value >= max;
    const Icon = dir < 0 ? Minus : Plus;
    return (
      <Pressable
        onPress={() => set(value + dir * step)}
        onLongPress={() => startRepeat(dir)}
        onPressOut={stopRepeat}
        delayLongPress={REPEAT_DELAY_MS}
        disabled={off}
        accessibilityRole="button"
        accessibilityLabel={`${dir < 0 ? '−' : '+'} ${label}`}
        accessibilityState={{ disabled: off }}
        testID={testID ? `${testID}-${dir < 0 ? 'dec' : 'inc'}` : undefined}
        hitSlop={lg ? 4 : 6}
        style={({ pressed }) => ({
          width: btnSize,
          height: btnSize,
          borderRadius: btnSize / 2,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: off ? 'transparent' : withAlpha(tint, pressed ? 0.26 : 0.14),
          transform: [{ scale: pressed ? 0.92 : 1 }],
        })}
      >
        <Icon size={lg ? 22 : 16} color={off ? c.text3 : tint} strokeWidth={2.4} />
      </Pressable>
    );
  };

  const numSize = lg ? 34 : font.callout;
  const unitVariant = lg ? 'body' : 'caption';
  // `fill` lets the value take the free space between the buttons; otherwise it keeps a steady width.
  const valueBox = fill ? { flex: 1, minWidth: 0 } : { minWidth: 76 };
  const valueNode = editing && entry ? (
    <View style={{ ...valueBox, flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', paddingHorizontal: 4 }}>
      <TextInput
        value={draft}
        onChangeText={setDraft}
        onSubmitEditing={commit}
        onBlur={commit}
        autoFocus
        placeholder={entryToText(entry, value, i18n.language)}
        placeholderTextColor={withAlpha(tint, 0.45)}
        keyboardType={entryKeyboard(entry)}
        returnKeyType="done"
        maxLength={8}
        accessibilityLabel={label}
        testID={testID ? `${testID}-input` : undefined}
        style={{
          minWidth: lg ? 56 : 28,
          padding: 0,
          textAlign: 'center',
          color: tint,
          fontSize: numSize,
          fontWeight: '700',
          borderBottomWidth: 2,
          borderBottomColor: tint,
          ...tabular,
        }}
      />
      {entrySuffix(entry) ? (
        <Txt variant={lg ? 'body' : 'footnote'} tone="secondary" style={{ marginLeft: 3 }}>
          {entrySuffix(entry)}
        </Txt>
      ) : null}
    </View>
  ) : (
    <Pressable
      onPress={startEditing}
      disabled={!entry}
      hitSlop={6}
      accessibilityRole={entry ? 'button' : undefined}
      accessibilityLabel={entry ? `${label}: ${shown}` : undefined}
      accessibilityHint={entry ? i18n.t('common.typeValue') : undefined}
      testID={testID ? `${testID}-value` : undefined}
      style={({ pressed }) => ({ ...valueBox, paddingHorizontal: 4, alignItems: 'center', opacity: pressed ? 0.6 : 1 })}
    >
      <View style={{ flexDirection: 'row', alignItems: 'baseline', maxWidth: '100%' }}>
        {/* A short tinted line under the number (not the unit) marks a value that can be typed. */}
        <View style={{ paddingBottom: entry ? 3 : 0, flexShrink: 1 }}>
          <Txt num style={{ fontSize: numSize, fontWeight: '700', color: c.text, letterSpacing: lg ? -0.8 : 0 }}>
            {num}
          </Txt>
          {entry ? (
            <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 2, borderRadius: 1, backgroundColor: withAlpha(tint, 0.55) }} />
          ) : null}
        </View>
        {unit ? (
          <Txt variant={unitVariant} tone="secondary" style={{ marginLeft: lg ? 5 : 3, fontWeight: '500' }}>
            {unit}
          </Txt>
        ) : null}
      </View>
    </Pressable>
  );

  return (
    <View
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: shown }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => set(value + (e.nativeEvent.actionName === 'increment' ? step : -step))}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 2,
        padding: lg ? 6 : 4,
        borderRadius: 999,
        alignSelf: fill ? 'stretch' : undefined,
        backgroundColor: inSheet ? c.canvas : c.sunken,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: c.line,
      }}
    >
      {btn(-1)}
      {valueNode}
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
    shadowColor: '#0B1220',
    shadowOpacity: 0.1,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
});
