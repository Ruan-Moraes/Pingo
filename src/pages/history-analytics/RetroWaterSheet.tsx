import { CalendarDays, Plus } from '@/shared/ui/icons';
import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { useHydroTempoStore } from '@/app/store/useHydroTempoStore';
import { useShallow } from 'zustand/react/shallow';
import { getHydrationProgressForDate } from '@/entities/hydration-log';
import { fromCalendarDateKey } from '@/shared/lib/logicalDate';
import { useFormat } from '@/shared/lib/useFormat';
import { radius } from '@/shared/theme/scale';
import { useTheme } from '@/shared/theme/ThemeContext';
import { ContainerVectorIcon } from '@/shared/ui/primitives';
import { Bar, Button, Sheet, Txt, useIsland } from '@/shared/ui/kit';
import { formatDate } from '@/shared/lib/dateFormat';
import { readAt } from '@/shared/lib/readAt';

/**
 * Retroactive water: date chip in the header, live day total, containers in a grid (same pattern as
 * the Today dock). Stays open to log several items; "Concluir" closes.
 */
export function RetroWaterSheet({ visible, dateKey, onClose, onCustom }: { visible: boolean; dateKey: string; onClose: () => void; onCustom: () => void }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const c = tokens.c;
  const f = useFormat();
  const island = useIsland();
  const { containers, dataRevision, todayLogicalDate, logCustomWater, removeHydrationEntry } = useHydroTempoStore(
    useShallow((s) => ({
      containers: s.containers,
      dataRevision: s.dataRevision,
      todayLogicalDate: s.todayLogicalDate,
      logCustomWater: s.logCustomWater,
      removeHydrationEntry: s.removeHydrationEntry,
    })),
  );
  const isToday = dateKey === todayLogicalDate;
  const day = useMemo(() => {
    return readAt(dataRevision, () => {
      return getHydrationProgressForDate(dateKey);
    });
  }, [dateKey, dataRevision]);
  const d = fromCalendarDateKey(dateKey);
  const p = day.totalGoalMl > 0 ? Math.min(1, day.consumedEffectiveMl / day.totalGoalMl) : 0;
  const met = day.goalMet;
  const dateLabel = `${formatDate(d, f.locale, { weekday: 'short' })} ${f.shortDate(d)}`;

  const add = (ml: number) => {
    // Today logs "now"; past days are logged at 12:00 (use "Outro" to pick the time).
    const at = new Date(d);
    at.setHours(12, 0, 0, 0);
    const id = isToday
      ? logCustomWater({ value: ml, unit: 'ml' })
      : logCustomWater({
          value: ml,
          unit: 'ml',
          logicalDate: dateKey,
          loggedAtIso: at.toISOString(),
        });
    const after = getHydrationProgressForDate(dateKey);
    island.show({
      title: t('ui.history.retroAdded', {
        volume: f.vol(ml),
        date: f.shortDate(d),
      }),
      sub: after.goalMet
        ? t('ui.today.addedSubMet', {
            consumed: f.vol(after.consumedEffectiveMl),
          })
        : t('ui.today.addedSub', {
            consumed: f.vol(after.consumedEffectiveMl),
            goal: f.vol(after.totalGoalMl),
            pct: after.totalGoalMl ? Math.round((after.consumedEffectiveMl / after.totalGoalMl) * 100) : 0,
          }),
      tone: 'water',
      onUndo: () => removeHydrationEntry(id),
    });
  };

  return (
    <Sheet visible={visible} onClose={onClose} testID="retro-water-sheet" footer={<Button label={t('common.done')} block onPress={onClose} />}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          marginBottom: 14,
        }}
      >
        <Txt variant="title3">{t('ui.history.addWater')}</Txt>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            borderRadius: 999,
            paddingVertical: 7,
            paddingHorizontal: 13,
            backgroundColor: c.canvas,
          }}
        >
          <CalendarDays size={15} color={c.text} strokeWidth={2} />
          <Txt variant="callout" style={{ fontWeight: '500' }}>
            {dateLabel}
          </Txt>
        </View>
      </View>
      <View
        style={{
          backgroundColor: c.sunken,
          borderRadius: radius.l,
          paddingVertical: 12,
          paddingHorizontal: 14,
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'baseline',
          }}
        >
          <Txt variant="footnote" tone="secondary">
            {t('ui.history.dayTotal')}
          </Txt>
          <Txt
            variant="footnote"
            style={{
              color: met ? c.success : c.text2,
              fontWeight: met ? '600' : '400',
            }}
          >
            {met ? t('ui.history.goalMet') : t('ui.history.pctOfGoal', { pct: Math.round(p * 100) })}
          </Txt>
        </View>
        <Txt
          num
          style={{
            fontSize: 24,
            fontWeight: '700',
            letterSpacing: -0.5,
            marginTop: 2,
          }}
        >
          {f.vol(day.consumedEffectiveMl)}{' '}
          <Txt variant="callout" tone="secondary" style={{ fontWeight: '500' }}>
            {t('ui.today.of', { goal: f.vol(day.totalGoalMl) })}
          </Txt>
        </Txt>
        <View style={{ marginTop: 10 }}>
          <Bar progress={p} color={met ? c.success : c.water} track={c.canvas} />
        </View>
      </View>
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: 8,
          marginTop: 14,
        }}
      >
        {containers.map((ct) => (
          <Pressable
            key={ct.id}
            onPress={() => add(ct.capacityMl)}
            accessibilityRole="button"
            accessibilityLabel={t('ui.history.addA11y', {
              name: ct.name,
              volume: f.vol(ct.capacityMl),
            })}
            style={({ pressed }) => ({
              width: '31.6%',
              borderRadius: radius.l,
              backgroundColor: c.waterSoft,
              paddingTop: 12,
              paddingBottom: 10,
              paddingHorizontal: 6,
              alignItems: 'center',
              gap: 4,
              opacity: pressed ? 0.75 : 1,
            })}
          >
            <ContainerVectorIcon iconKey={ct.iconKey} color={c.water} size={22} />
            <Txt variant="calloutStrong" num>
              +{f.vol(ct.capacityMl)}
            </Txt>
            <Txt variant="caption" tone="secondary">
              {ct.name}
            </Txt>
          </Pressable>
        ))}
        <Pressable
          onPress={onCustom}
          accessibilityRole="button"
          style={({ pressed }) => ({
            width: '31.6%',
            borderRadius: radius.l,
            backgroundColor: c.canvas,
            paddingTop: 12,
            paddingBottom: 10,
            paddingHorizontal: 6,
            alignItems: 'center',
            gap: 4,
            opacity: pressed ? 0.75 : 1,
          })}
        >
          <Plus size={22} color={c.accent} strokeWidth={2} />
          <Txt variant="calloutStrong">{t('ui.today.other')}</Txt>
          <Txt variant="caption" tone="secondary">
            {t('ui.history.value')}
          </Txt>
        </Pressable>
      </View>
      <Txt variant="footnote" tone="secondary" style={{ marginTop: 14 }}>
        {isToday ? t('ui.history.loggedNow') : t('ui.history.loggedAtNoon')}
      </Txt>
    </Sheet>
  );
}
