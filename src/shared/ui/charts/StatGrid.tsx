import React from 'react';
import { View } from 'react-native';
import { Txt, type TxtTone } from '@/shared/ui/kit';

export interface Stat {
  label: string;
  value: string;
  sub?: string;
  subTone?: TxtTone;
}

/** Two-column KPI tiles (label, large number, small note), as on History › Trends. */
export function StatGrid({ stats }: { stats: Stat[] }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 16, marginVertical: 18, marginHorizontal: 2 }}>
      {stats.map((s) => (
        <View key={s.label} style={{ width: '48%' }} accessible accessibilityLabel={`${s.label}: ${s.value}${s.sub ? `, ${s.sub}` : ''}`}>
          <Txt variant="footnote" tone="secondary">{s.label}</Txt>
          <Txt num style={{ fontSize: 24, fontWeight: '700' }}>{s.value}</Txt>
          {s.sub ? <Txt variant="caption" tone={s.subTone ?? 'tertiary'}>{s.sub}</Txt> : null}
        </View>
      ))}
    </View>
  );
}
