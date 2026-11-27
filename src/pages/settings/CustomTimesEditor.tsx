import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { parseTimeHmToMinutes } from '@/shared/lib/logicalDate';
import { radius } from '@/shared/theme/scale';
import { useTheme } from '@/shared/theme/ThemeContext';
import { Minus, Plus, X } from '@/shared/ui/icons';
import { GroupBlock, Txt } from '@/shared/ui/kit';
import { hm } from './settingsKit';

const COLS = 3;
const GAP = 8;

/**
 * "Horários" editor for fixed-time reminders: a 24 h strip (awake window + one dot per time), an even
 * 3-column grid of times, and a single add bar (− time + | Adicionar).
 */
export function CustomTimesEditor({
  times,
  onChange,
  wakeMin,
  sleepMin,
  _index,
}: {
  times: string[];
  onChange: (next: string[]) => void;
  wakeMin: number;
  sleepMin: number;
  _index?: number;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const c = tokens.c;
  const [draft, setDraft] = useState(12 * 60);
  const [w, setW] = useState(0);
  const sorted = [...times].sort((a, b) => parseTimeHmToMinutes(a) - parseTimeHmToMinutes(b));
  const draftHm = hm(draft);
  const exists = times.includes(draftHm);
  const tileW = w > 0 ? (w - GAP * (COLS - 1)) / COLS : undefined;

  const awake = (m: number) => (wakeMin <= sleepMin ? m >= wakeMin && m <= sleepMin : m >= wakeMin || m <= sleepMin);
  const pct = (m: number) => `${(m / 1440) * 100}%` as const;
  const awakeLen = (sleepMin - wakeMin + 1440) % 1440;

  const add = () => {
    if (exists) return;
    onChange([...times, draftHm].sort((a, b) => parseTimeHmToMinutes(a) - parseTimeHmToMinutes(b)));
  };

  return (
    <GroupBlock _index={_index}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <Txt variant="bodyMedium">{t('ui.settings.times')}</Txt>
        <Txt variant="footnote" tone="secondary">
          {t('ui.settings.timesCount', { count: times.length })}
        </Txt>
      </View>

      {/* Day strip: awake window shaded, one dot per reminder (grey when it falls while asleep). */}
      <View style={{ marginTop: 14 }} accessible={false} importantForAccessibility="no-hide-descendants">
        <View style={{ height: 8, borderRadius: 4, backgroundColor: c.sunken, overflow: 'visible' }}>
          {wakeMin + awakeLen <= 1440 ? (
            <View style={[styles.awake, { left: pct(wakeMin), width: pct(awakeLen), backgroundColor: c.waterSoft }]} />
          ) : (
            <>
              <View style={[styles.awake, { left: pct(wakeMin), right: 0, backgroundColor: c.waterSoft }]} />
              <View style={[styles.awake, { left: 0, width: pct(wakeMin + awakeLen - 1440), backgroundColor: c.waterSoft }]} />
            </>
          )}
          {sorted.map((tm) => {
            const m = parseTimeHmToMinutes(tm);
            return (
              <View
                key={tm}
                style={{
                  position: 'absolute',
                  top: -3,
                  left: pct(m),
                  marginLeft: -7,
                  width: 14,
                  height: 14,
                  borderRadius: 7,
                  borderWidth: 2,
                  borderColor: c.surface,
                  backgroundColor: awake(m) ? c.water : c.text3,
                }}
              />
            );
          })}
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
          {['00h', '06h', '12h', '18h', '24h'].map((h) => (
            <Txt key={h} variant="caption" tone="tertiary" num>
              {h}
            </Txt>
          ))}
        </View>
      </View>

      {/* Even grid: every tile has the same width, so columns line up. */}
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GAP, marginTop: 14 }}>
        {sorted.length === 0 ? (
          <Txt variant="callout" tone="secondary" oneLine={false}>
            {t('ui.settings.noTimes')}
          </Txt>
        ) : (
          sorted.map((tm) => {
            const asleep = !awake(parseTimeHmToMinutes(tm));
            return (
              <View
                key={tm}
                style={{
                  width: tileW,
                  flexDirection: 'row',
                  alignItems: 'center',
                  height: 44,
                  paddingLeft: 12,
                  borderRadius: radius.m,
                  backgroundColor: c.sunken,
                }}
              >
                <Txt num style={{ flex: 1, fontSize: 17, fontWeight: '600', color: asleep ? c.text3 : c.text }}>
                  {tm}
                </Txt>
                <Pressable
                  onPress={() => onChange(times.filter((x) => x !== tm))}
                  accessibilityRole="button"
                  accessibilityLabel={t('ui.settings.removeTime', { time: tm })}
                  hitSlop={4}
                  style={({ pressed }) => ({ width: 36, height: 44, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.5 : 1 })}
                >
                  <X size={15} color={c.text3} strokeWidth={2.2} />
                </Pressable>
              </View>
            );
          })
        )}
      </View>

      {/* Add bar: pick a time and add it, in one control. */}
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 12, height: 52, borderRadius: radius.m, borderWidth: 1, borderColor: c.line, paddingLeft: 4, paddingRight: 6 }}>
        <Pressable
          onPress={() => setDraft((v) => (v - 15 + 1440) % 1440)}
          accessibilityRole="button"
          accessibilityLabel={`${t('ui.custom.time')} −15 min`}
          style={({ pressed }) => [styles.stepBtn, pressed && { backgroundColor: c.sunken }]}
        >
          <Minus size={18} color={c.accent} strokeWidth={2.4} />
        </Pressable>
        <Txt num accessibilityLabel={t('ui.custom.time')} style={{ minWidth: 64, textAlign: 'center', fontSize: 20, fontWeight: '700', color: c.text }}>
          {draftHm}
        </Txt>
        <Pressable
          onPress={() => setDraft((v) => (v + 15) % 1440)}
          accessibilityRole="button"
          accessibilityLabel={`${t('ui.custom.time')} +15 min`}
          style={({ pressed }) => [styles.stepBtn, pressed && { backgroundColor: c.sunken }]}
        >
          <Plus size={18} color={c.accent} strokeWidth={2.4} />
        </Pressable>
        <View style={{ flex: 1 }} />
        <Pressable
          onPress={add}
          disabled={exists}
          accessibilityRole="button"
          accessibilityState={{ disabled: exists }}
          accessibilityLabel={exists ? t('ui.settings.timeExists') : t('ui.settings.addThisTime', { time: draftHm })}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            height: 38,
            paddingHorizontal: 14,
            borderRadius: radius.s + 2,
            backgroundColor: exists ? c.sunken : c.accent,
            opacity: pressed ? 0.85 : 1,
          })}
        >
          {exists ? null : <Plus size={16} color={c.onAccent} strokeWidth={2.4} />}
          <Txt variant="calloutStrong" style={{ color: exists ? c.text3 : c.onAccent }}>
            {exists ? t('ui.settings.timeExists') : t('ui.settings.add')}
          </Txt>
        </Pressable>
      </View>
    </GroupBlock>
  );
}

const styles = StyleSheet.create({
  awake: { position: 'absolute', top: 0, bottom: 0, borderRadius: 4 },
  stepBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
