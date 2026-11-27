/**
 * Legacy primitives, now thin adapters over the design system v2 kit (`@/shared/ui/kit`).
 * New screens import from the kit directly; this file keeps the old API for the onboarding flow
 * and shared helpers (haptics, container icons).
 */
import * as Haptics from 'expo-haptics';
import { Beaker, Coffee, CupSoda, Droplet, FlaskConical, GlassWater, Milk } from '@/shared/ui/icons';
import React from 'react';
import { Pressable, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import { tabular } from '@/shared/theme/scale';
import { useTheme } from '@/shared/theme/ThemeContext';
import { Card as KitCard, Field, Screen, Segmented, Txt, type ButtonKind } from './kit';
import { Button } from './kit/controls';

export function triggerHaptic(type: 'light' | 'medium' | 'success' | 'warning' = 'light', enabled = true) {
  if (!enabled) return;
  try {
    if (type === 'success') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    else if (type === 'warning') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    else if (type === 'medium') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    else void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  } catch {
    // Ignore on unsupported simulator/test environment
  }
}

export function ScreenContainer({
  children,
  scrollable = true,
  edges = ['top', 'left', 'right'],
  contentStyle,
  testID,
}: {
  children: React.ReactNode;
  scrollable?: boolean;
  edges?: ('top' | 'bottom' | 'left' | 'right')[];
  contentStyle?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  return (
    <Screen scroll={scrollable} edges={edges} testID={testID} contentStyle={[{ paddingTop: 12, paddingBottom: 36, gap: 16 }, contentStyle]}>
      {children}
    </Screen>
  );
}

export function Card({
  children,
  style,
  onPress,
  accessibilityLabel,
  testID,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  accessibilityLabel?: string;
  testID?: string;
}) {
  return (
    <KitCard style={[{ gap: 10 }, style]} onPress={onPress} accessibilityLabel={accessibilityLabel} testID={testID}>
      {children}
    </KitCard>
  );
}

const KIND: Record<'primary' | 'secondary' | 'outline' | 'danger' | 'ghost', ButtonKind> = {
  primary: 'primary',
  secondary: 'tonal',
  outline: 'neutral',
  danger: 'danger',
  ghost: 'plain',
};

export function AppButton({
  label,
  onPress,
  variant = 'primary',
  icon,
  disabled = false,
  fullWidth = false,
  size = 'md',
  testID,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';
  icon?: React.ReactNode;
  disabled?: boolean;
  fullWidth?: boolean;
  size?: 'sm' | 'md' | 'lg';
  testID?: string;
  accessibilityLabel?: string;
}) {
  const btn = (
    <Button
      label={label}
      onPress={onPress}
      kind={KIND[variant]}
      size={size === 'sm' ? 'sm' : 'md'}
      block={fullWidth}
      disabled={disabled}
      testID={testID}
      accessibilityLabel={accessibilityLabel}
    />
  );
  if (!icon) return btn;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', alignSelf: fullWidth ? 'stretch' : 'auto' }}>
      <View style={{ position: 'absolute', left: 16, zIndex: 1 }} pointerEvents="none">
        {icon}
      </View>
      <View style={{ flex: fullWidth ? 1 : undefined }}>{btn}</View>
    </View>
  );
}

export function Chip({
  label,
  selected = false,
  onPress,
  icon,
  testID,
}: {
  label: string;
  selected?: boolean;
  onPress: () => void;
  icon?: React.ReactNode;
  accentHex?: string;
  testID?: string;
}) {
  const { tokens } = useTheme();
  const c = tokens.c;
  return (
    <Pressable
      onPress={onPress}
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        minHeight: 40,
        borderRadius: 999,
        paddingVertical: 7,
        paddingHorizontal: 13,
        backgroundColor: selected ? c.accent : c.sunken,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      {icon}
      <Txt variant="callout" style={{ fontWeight: '500', color: selected ? c.onAccent : c.text }}>
        {label}
      </Txt>
    </Pressable>
  );
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (val: T) => void;
}) {
  return <Segmented options={options} value={value} onChange={onChange} />;
}

export function LabeledInput({ label, style, ...props }: TextInputProps & { label: string; style?: StyleProp<TextStyle> }) {
  return <Field label={label} style={style} {...props} />;
}

export function ContainerVectorIcon({ iconKey, color, size = 20 }: { iconKey: string; color: string; size?: number }) {
  switch (iconKey) {
    case 'mug':
    case 'coffee':
      return <Coffee size={size} color={color} strokeWidth={2} />;
    case 'bottle':
      return <CupSoda size={size} color={color} strokeWidth={2} />;
    case 'sport_bottle':
      return <FlaskConical size={size} color={color} strokeWidth={2} />;
    case 'jug':
      return <Milk size={size} color={color} strokeWidth={2} />;
    case 'beaker':
      return <Beaker size={size} color={color} strokeWidth={2} />;
    case 'glass':
      return <GlassWater size={size} color={color} strokeWidth={2} />;
    default:
      return <Droplet size={size} color={color} strokeWidth={2} />;
  }
}

export const tabularTextStyle: TextStyle = tabular;
