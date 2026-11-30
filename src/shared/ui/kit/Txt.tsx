import React from 'react';
import { Text, type TextProps, type TextStyle } from 'react-native';
import { em, font, tabular } from '@/shared/theme/scale';
import { useTheme } from '@/shared/theme/ThemeContext';

export type TxtVariant =
  | 'largeTitle'
  | 'title2'
  | 'title3'
  | 'headline'
  | 'body'
  | 'bodyMedium'
  | 'callout'
  | 'calloutStrong'
  | 'footnote'
  | 'footnoteStrong'
  | 'caption'
  | 'micro';

export type TxtTone = 'primary' | 'secondary' | 'tertiary' | 'accent' | 'water' | 'workout' | 'focus' | 'danger' | 'warning' | 'onAccent';

const VARIANTS: Record<TxtVariant, TextStyle> = {
  largeTitle: { fontSize: font.title1, fontWeight: '700', letterSpacing: em(font.title1, -0.02) },
  title2: { fontSize: font.title2, fontWeight: '700', letterSpacing: em(font.title2, -0.01) },
  title3: { fontSize: font.title3, fontWeight: '700' },
  headline: { fontSize: font.body, fontWeight: '600' },
  body: { fontSize: font.body, fontWeight: '400' },
  bodyMedium: { fontSize: font.body, fontWeight: '500' },
  callout: { fontSize: font.callout, fontWeight: '400' },
  calloutStrong: { fontSize: font.callout, fontWeight: '600' },
  footnote: { fontSize: font.footnote, fontWeight: '400' },
  footnoteStrong: { fontSize: font.footnote, fontWeight: '600' },
  caption: { fontSize: font.caption, fontWeight: '400' },
  micro: { fontSize: font.micro, fontWeight: '600' },
};

export interface TxtProps extends TextProps {
  variant?: TxtVariant;
  tone?: TxtTone;
  num?: boolean;
  /** Single line with ellipsis (default true: the design never wraps labels). */
  oneLine?: boolean;
}

export function Txt({
  variant = 'body',
  tone = 'primary',
  num,
  oneLine = true,
  style,
  ...rest
}: TxtProps) {
  const { tokens } = useTheme();
  const c = tokens.c;
  const color = {
    primary: c.text,
    secondary: c.text2,
    tertiary: c.text3,
    accent: c.accent,
    water: c.water,
    workout: c.workout,
    focus: c.focus,
    danger: c.danger,
    warning: c.warning,
    onAccent: c.onAccent,
  }[tone];
  return (
    <Text
      numberOfLines={oneLine ? 1 : undefined}
      ellipsizeMode="tail"
      maxFontSizeMultiplier={1.6}
      {...rest}
      style={[VARIANTS[variant], { color }, num ? tabular : null, style]}
    />
  );
}
