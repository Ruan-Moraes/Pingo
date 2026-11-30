import React from 'react';
import { View } from 'react-native';
import { useTheme } from '@/shared/theme/ThemeContext';

/** One horizontal bar split into colored shares (e.g. time per task). */
export function ShareBar({ parts, height = 12 }: { parts: { value: number; color: string }[]; height?: number }) {
  const { tokens } = useTheme();
  const total = parts.reduce((s, p) => s + p.value, 0);
  return (
    <View style={{ flexDirection: 'row', height, borderRadius: height / 2, overflow: 'hidden', backgroundColor: tokens.c.sunken, gap: 2 }}>
      {total > 0
        ? parts
            .filter((p) => p.value > 0)
            .map(({ value: share, color }, i) => <View key={i} style={{ flex: share, backgroundColor: color }} />)
        : null}
    </View>
  );
}
