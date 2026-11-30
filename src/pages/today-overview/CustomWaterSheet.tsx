import { CalendarDays, Minus, Plus } from '@/shared/ui/icons';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';
import { useHydroTempoStore } from '@/app/store/useHydroTempoStore';
import { BEVERAGE_HYDRATION_FACTORS, type BeverageType } from '@/entities/hydration-log';
import { addDaysToDateKey, fromCalendarDateKey } from '@/shared/lib/logicalDate';
import { nowMinuteRounded } from '@/shared/lib/reminders';
import { useFormat } from '@/shared/lib/useFormat';
import { useTheme } from '@/shared/theme/ThemeContext';
import { Button, Chip, Group, GroupBlock, Row, Segmented, Sheet, Stepper, Txt } from '@/shared/ui/kit';

export const BEVERAGES: BeverageType[] = ['WATER', 'TEA', 'ISOTONIC', 'COFFEE', 'JUICE'];

export interface When {
  logicalDate: string;
  loggedAtIso: string;
}

/** "Outro valor": big ± stepper (no keyboard), quick adds, drink, and an optional day/time. */
export function CustomWaterSheet({
  visible,
  onClose,
  onSubmit,
  fixedDate,
}: {
  visible: boolean;
  onClose: () => void;
  onSubmit: (ml: number, bev: BeverageType, when: When | null) => void;
  /** When set (History retro flow), the day is fixed and only the time can change. */
  fixedDate?: string | null;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const c = tokens.c;
  const f = useFormat();
  const today = useHydroTempoStore((s) => s.todayLogicalDate);
  const bevEnabled = useHydroTempoStore((s) => s.settings.beverageTypesEnabled);
  const [ml, setMl] = useState(300);
  const [bev, setBev] = useState<BeverageType>('WATER');
  const [whenOpen, setWhenOpen] = useState(false);
  const [dayOffset, setDayOffset] = useState(0);
  const [minute, setMinute] = useState(12 * 60);

  // Reset when the sheet opens (state adjustment during render, no effect).
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setWhenOpen(!!fixedDate);
      setDayOffset(0);
      setMinute(fixedDate ? 12 * 60 : nowMinuteRounded());
    }
  }

  const dateKey = fixedDate ?? addDaysToDateKey(today, -dayOffset);
  const when: When | null =
    whenOpen || fixedDate
      ? (() => {
          const d = fromCalendarDateKey(dateKey);
          d.setHours(Math.floor(minute / 60), minute % 60, 0, 0);
          return { logicalDate: dateKey, loggedAtIso: d.toISOString() };
        })()
      : null;
  const hm = `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
  const dayLabel = dayOffset === 0 && !fixedDate ? t('common.today') : f.shortDate(fromCalendarDateKey(dateKey));

  const round = (sign: 1 | -1) => setMl((v) => Math.max(50, Math.min(2000, v + sign * 50)));

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={fixedDate ? t('ui.custom.retroTitle', { date: f.shortDate(fromCalendarDateKey(fixedDate)) }) : t('ui.custom.title')}
      description={t('ui.custom.description')}
      testID="custom-water-sheet"
      footer={
        <Button
          label={t('ui.custom.register', { volume: f.vol(ml) })}
          block
          onPress={() => onSubmit(ml, bevEnabled ? bev : 'WATER', when)}
          testID="custom-water-submit"
        />
      }
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16, marginTop: 6, marginBottom: 12 }}>
        <Pressable
          onPress={() => round(-1)}
          accessibilityRole="button"
          accessibilityLabel={t('ui.custom.less', { step: f.vol(50) })}
          style={({ pressed }) => ({ width: 52, height: 52, borderRadius: 26, backgroundColor: c.sunken, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}
        >
          <Minus size={22} color={c.text} strokeWidth={2} />
        </Pressable>
        <Txt num style={{ fontSize: 44, fontWeight: '700', minWidth: 150, textAlign: 'center', letterSpacing: -0.9 }} accessibilityLiveRegion="polite">
          {f.vol(ml)}
        </Txt>
        <Pressable
          onPress={() => round(1)}
          accessibilityRole="button"
          accessibilityLabel={t('ui.custom.more', { step: f.vol(50) })}
          style={({ pressed }) => ({ width: 52, height: 52, borderRadius: 26, backgroundColor: c.sunken, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}
        >
          <Plus size={22} color={c.text} strokeWidth={2} />
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row', gap: 6, justifyContent: 'center', marginBottom: 16 }}>
        {[50, 100, 250].map((v) => (
          <Chip key={v} label={`+${v}`} onPress={() => setMl((x) => Math.min(2000, x + v))} />
        ))}
      </View>
      {bevEnabled ? (
        <>
          <Txt variant="footnote" tone="secondary" style={{ marginBottom: 6 }}>
            {t('ui.custom.beverage')}
          </Txt>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }} style={{ marginBottom: 16 }}>
            {BEVERAGES.map((b) => (
              <Chip
                key={b}
                label={`${t(`ui.bev.${b}`)}${BEVERAGE_HYDRATION_FACTORS[b] < 1 ? ` ${Math.round(BEVERAGE_HYDRATION_FACTORS[b] * 100)}%` : ''}`}
                selected={bev === b}
                onPress={() => setBev(b)}
              />
            ))}
          </ScrollView>
        </>
      ) : null}
      <Group style={{ marginBottom: 4 }}>
        <Row
          icon={CalendarDays}
          title={whenOpen || fixedDate ? `${dayLabel}, ${hm}` : t('ui.custom.whenNow')}
          sub={t('ui.custom.whenSub')}
          chevron={!whenOpen && !fixedDate}
          onPress={fixedDate ? undefined : () => setWhenOpen((v) => !v)}
        />
        {whenOpen || fixedDate ? (
          <GroupBlock style={{ gap: 12 }}>
            {!fixedDate ? (
              <Segmented
                options={[0, 1, 2].map((o) => ({
                  value: o,
                  label: o === 0 ? t('common.today') : f.shortDate(fromCalendarDateKey(addDaysToDateKey(today, -o))),
                }))}
                value={dayOffset}
                onChange={setDayOffset}
              />
            ) : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Txt variant="body">{t('ui.custom.time')}</Txt>
              <Stepper
                value={minute}
                step={15}
                min={0}
                max={23 * 60 + 45}
                onChange={setMinute}
                format={() => hm}
                label={t('ui.custom.time')}
                entry={{ kind: 'clock' }}
              />
            </View>
          </GroupBlock>
        ) : null}
      </Group>
    </Sheet>
  );
}
