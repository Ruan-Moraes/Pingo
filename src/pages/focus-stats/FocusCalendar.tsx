import React, { useState } from 'react';
import { View } from 'react-native';
import { useHydroTempoStore } from '@/app/store/useHydroTempoStore';
import { useFocusStore } from '@/app/store/useFocusStore';
import { getFocusMonthDays } from '@/entities/focus';
import { formatDate } from '@/shared/lib/dateFormat';
import { readAt } from '@/shared/lib/readAt';
import { useTheme } from '@/shared/theme/ThemeContext';
import { withAlpha } from '@/shared/theme/tokens';
import { ChevronLeft, ChevronRight } from '@/shared/ui/icons';
import { Card, IconButton, Txt } from '@/shared/ui/kit';
import { useTranslation } from 'react-i18next';

/** Month heatmap: the more focus a day had, the stronger its color; a ring marks days on goal. */
export function FocusCalendar() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const c = tokens.c;
  const locale = useHydroTempoStore((s) => s.effectiveLocale);
  const firstDay = useHydroTempoStore((s) => s.settings.firstDayOfWeek);
  const today = useHydroTempoStore((s) => s.todayLogicalDate);
  const revision = useFocusStore((s) => s.revision);
  const [offset, setOffset] = useState(0);
  const base = new Date(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1 + offset, 1, 12);
  const y = base.getFullYear();
  const m = base.getMonth();
  const days = readAt(revision, () => getFocusMonthDays(y, m));
  const maxMs = Math.max(1, ...[...days.values()].map((d) => d.focusMs));
  const lead = (new Date(y, m, 1).getDay() - firstDay + 7) % 7;
  const count = new Date(y, m + 1, 0).getDate();
  const cells: (number | null)[] = [...Array.from({ length: lead }, () => null), ...Array.from({ length: count }, (_, i) => i + 1)];
  const monthTitle = formatDate(base, locale, { month: 'long', year: 'numeric' });
  const isCurrentMonth = offset >= 0;
  const weekdays = Array.from({ length: 7 }, (_, i) => formatDate(new Date(2024, 0, 7 + ((i + firstDay) % 7)), locale, { weekday: 'narrow' }));

  return (
    <Card>
      {/* Both arrows keep the same 40 pt box so the title stays centred. The row is pulled out so each arrow's
          tip (17.5 pt inside its box: 10 pt of box padding + the chevron's inset in a 20 pt icon) meets the
          edge of the day cells (3 pt in). */}
      <View style={{ flexDirection: 'row', alignItems: 'center', marginHorizontal: -14.5 }}>
        <IconButton icon={ChevronLeft} label={t('ui.history.prevMonth')} onPress={() => setOffset((o) => o - 1)} />
        <Txt variant="calloutStrong" style={{ flex: 1, textAlign: 'center' }}>
          {monthTitle.charAt(0).toUpperCase() + monthTitle.slice(1)}
        </Txt>
        <IconButton
          icon={ChevronRight}
          label={t('ui.history.nextMonth')}
          color={isCurrentMonth ? c.line : c.text}
          onPress={isCurrentMonth ? undefined : () => setOffset((o) => Math.min(0, o + 1))}
        />
      </View>
      <View style={{ flexDirection: 'row', marginTop: 8 }}>
        {weekdays.map((w, i) => (
          <Txt key={i} variant="micro" tone="tertiary" style={{ flex: 1, textAlign: 'center' }}>
            {w.toUpperCase()}
          </Txt>
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 6 }}>
        {cells.map((d, i) => {
          if (d === null) return <View key={`e${i}`} style={{ width: `${100 / 7}%`, aspectRatio: 1 }} />;
          const key = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
          const info = days.get(key);
          const ratio = info ? 0.18 + 0.82 * (info.focusMs / maxMs) : 0;
          const met = !!info && info.completed >= info.goal;
          const minutes = info ? Math.round(info.focusMs / 60_000) : 0;
          return (
            <View
              key={key}
              style={{ width: `${100 / 7}%`, aspectRatio: 1, padding: 3 }}
              accessible
              accessibilityLabel={`${formatDate(new Date(y, m, d, 12), locale, { day: 'numeric', month: 'long' })}${info ? `, ${t('ui.focus.dayFocus', { count: info.completed, min: minutes })}` : ''}`}
            >
              <View
                style={{
                  flex: 1,
                  borderRadius: 8,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: info ? withAlpha(c.focus, ratio) : c.sunken,
                  borderWidth: met ? 2 : key === today ? 1 : 0,
                  borderColor: met ? c.focus : c.text3,
                }}
              >
                <Txt variant="caption" num style={{ color: ratio > 0.6 ? c.onFocus : c.text2, fontWeight: key === today ? '700' : '400' }}>
                  {d}
                </Txt>
              </View>
            </View>
          );
        })}
      </View>
    </Card>
  );
}
