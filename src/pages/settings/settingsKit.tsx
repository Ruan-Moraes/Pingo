import { Check } from '@/shared/ui/icons';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '@/shared/theme/ThemeContext';
import { GroupBlock, Txt } from '@/shared/ui/kit';
import { formatDate } from '@/shared/lib/dateFormat';

/** Radio list with the indicator on the left (prototype `.st-radio`). Render inside a Group. */
export function RadioRows<T extends string | number>({
  options,
  value,
  onChange,
  _index,
}: {
  options: { value: T; label: string; sub?: string }[];
  value: T;
  onChange: (v: T) => void;
  _index?: number;
}) {
  const { tokens } = useTheme();
  const c = tokens.c;
  return (
    <View accessibilityRole="radiogroup">
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            onPress={() => onChange(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={o.sub ? `${o.label}, ${o.sub}` : o.label}
            style={({ pressed }) => [
              { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, paddingHorizontal: 14 },
              pressed && { backgroundColor: c.sunken },
            ]}
          >
            {i > 0 || _index ? <View style={[styles.sep, { backgroundColor: c.line }]} /> : null}
            <View
              style={{
                width: 22,
                height: 22,
                borderRadius: 11,
                borderWidth: 2,
                borderColor: on ? c.accent : c.line,
                backgroundColor: on ? c.accent : 'transparent',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {on ? <Check size={13} color={c.onAccent} strokeWidth={3} /> : null}
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt variant="bodyMedium">{o.label}</Txt>
              {o.sub ? (
                <Txt variant="footnote" tone="secondary">
                  {o.sub}
                </Txt>
              ) : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Block with title / subtitle and a control under it (prototype `blk`). */
export function Block({
  title,
  sub,
  children,
  right,
  _index,
}: {
  title?: string;
  sub?: string;
  children?: React.ReactNode;
  right?: React.ReactNode;
  _index?: number;
}) {
  return (
    <GroupBlock _index={_index}>
      {title || right ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {title ? (
            <Txt variant="body" style={{ flex: 1 }}>
              {title}
            </Txt>
          ) : null}
          {right}
        </View>
      ) : null}
      {sub ? (
        <Txt variant="footnote" tone="secondary" style={{ marginTop: 2 }}>
          {sub}
        </Txt>
      ) : null}
      {children ? <View style={{ marginTop: title || sub ? 10 : 0 }}>{children}</View> : null}
    </GroupBlock>
  );
}

/** Seven round day toggles. `mask` bit 0 = Sunday … bit 6 = Saturday. */
export function DaysPicker({
  mask,
  onToggle,
  firstDay,
  locale,
  label,
}: {
  mask: number;
  onToggle: (dayIdx: number) => void;
  firstDay: 0 | 1;
  locale: string;
  label: string;
}) {
  const { tokens } = useTheme();
  const c = tokens.c;
  const order = Array.from({ length: 7 }, (_, i) => (i + firstDay) % 7);
  return (
    <View accessibilityRole="none" accessibilityLabel={label} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 4 }}>
      {order.map((d) => {
        const on = (mask & (1 << d)) !== 0;
        const date = new Date(2024, 0, 7 + d);
        return (
          <Pressable
            key={d}
            onPress={() => onToggle(d)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={formatDate(date, locale, { weekday: 'long' })}
            style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: on ? c.accent : c.sunken, alignItems: 'center', justifyContent: 'center' }}
          >
            <Txt variant="footnoteStrong" style={{ color: on ? c.onAccent : c.text2 }}>
              {formatDate(date, locale, { weekday: 'narrow' }).toUpperCase()}
            </Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

export const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

const styles = StyleSheet.create({
  sep: { position: 'absolute', top: 0, left: 0, right: 0, height: StyleSheet.hairlineWidth * 2 },
});
