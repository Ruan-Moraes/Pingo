import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View, useWindowDimensions } from 'react-native';
import { useShallow } from 'zustand/react/shallow';
import { useFocusStore } from '@/app/store/useFocusStore';
import { useHydroTempoStore } from '@/app/store/useHydroTempoStore';
import { FOCUS_TASK_COLORS, getFocusLifetime, getFocusPeriodAnalytics, type FocusPeriod } from '@/entities/focus';
import { formatDate } from '@/shared/lib/dateFormat';
import { formatMinutesOfDay, fromCalendarDateKey } from '@/shared/lib/logicalDate';
import { readAt } from '@/shared/lib/readAt';
import { useTheme } from '@/shared/theme/ThemeContext';
import { withAlpha } from '@/shared/theme/tokens';
import { BarChart, ShareBar, StatGrid } from '@/shared/ui/charts';
import { ChartColumn, History } from '@/shared/ui/icons';
import { Card, EmptyState, Group, Header, Row, Screen, Section, Segmented, Txt } from '@/shared/ui/kit';
// Own component, so moving between months does not re-render the charts.
import { FocusCalendar } from './FocusCalendar';

/**
 * Focus statistics, simplest first: KPIs, focus per day against the goal, where it went wrong
 * (interruptions by day and hour), best hours, time per task, month calendar and the lifetime total.
 */
export function FocusStatsPage() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const c = tokens.c;
  const { width } = useWindowDimensions();
  const { today, locale } = useHydroTempoStore(useShallow((s) => ({ today: s.todayLogicalDate, locale: s.effectiveLocale })));
  const { revision, streak } = useFocusStore(useShallow((s) => ({ revision: s.revision, streak: s.streak })));
  const [period, setPeriod] = useState<FocusPeriod>('7d');
  const a = useMemo(() => readAt(revision, () => getFocusPeriodAnalytics(period, today)), [revision, period, today]);
  const life = useMemo(() => readAt(revision, () => getFocusLifetime()), [revision]);
  const W = width - 36;
  const min = (n: number) => (n >= 120 ? t('ui.focus.statsPage.hours', { count: Math.round(n / 6) / 10 }) : t('ui.focus.statsPage.minutes', { count: n }));
  const hour = (h: number) => formatMinutesOfDay(h * 60, locale);

  if (life.completed === 0 && a.completed + a.abandoned === 0) {
    return (
      <Screen testID="focus-stats-screen">
        <Header title={t('ui.focus.statsPage.title')} back />
        <EmptyState icon={ChartColumn} title={t('ui.focus.statsPage.emptyTitle')} body={t('ui.focus.statsPage.emptyBody')} />
        <Group>
          <Row icon={History} title={t('ui.focus.statsPage.history')} chevron onPress={() => router.push('/focus/history')} />
        </Group>
      </Screen>
    );
  }

  const delta = a.deltaPct;
  const daysInPeriod = period === '7d' ? 7 : period === '30d' ? 30 : 365;
  const sessionsSeries = a.series.map((s) => ({
    value: period === '12m' ? s.focusMin : s.completed,
    label: s.label,
    color: s.goalMet ? c.focus : withAlpha(c.focus, 0.45),
    stack: period === '12m' ? undefined : s.abandoned > 0 ? { value: s.abandoned, color: withAlpha(c.danger, 0.55) } : undefined,
  }));
  const dailyGoal = a.series.length ? a.series[a.series.length - 1]!.goal : null;
  const abandonedByHour = a.byHour.map((h) => ({
    value: h.abandoned,
    label: h.hour % 6 === 0 ? hour(h.hour) : undefined,
    color: h.hour === a.worstHour ? c.danger : withAlpha(c.danger, 0.4),
  }));
  const focusByHour = a.byHour.map((h) => ({
    value: h.focusMin,
    label: h.hour % 6 === 0 ? hour(h.hour) : undefined,
    color: h.hour === a.bestHour ? c.focus : withAlpha(c.focus, 0.4),
  }));
  const tasks = a.byTask.slice(0, 6).map((x, i) => ({ ...x, color: x.colorHex ?? (x.taskId ? FOCUS_TASK_COLORS[i % FOCUS_TASK_COLORS.length]! : c.text3) }));
  const weekday = a.bestWeekday !== null ? formatDate(new Date(2024, 0, 7 + a.bestWeekday), locale, { weekday: 'long' }) : null;

  return (
    <Screen testID="focus-stats-screen">
      <Header title={t('ui.focus.statsPage.title')} back />
      <Segmented
        options={(['7d', '30d', '12m'] as FocusPeriod[]).map((p) => ({ value: p, label: t(`ui.focus.statsPage.period.${p}`) }))}
        value={period}
        onChange={setPeriod}
        testIDPrefix="focus-stats-period"
      />

      <StatGrid
        stats={[
          { label: t('ui.focus.statsPage.total'), value: min(a.totalFocusMin), sub: t('ui.focus.trends.tileSub', { count: a.completed }) },
          {
            label: t('ui.focus.statsPage.avg'),
            value: min(a.avgDailyFocusMin),
            sub: a.prevAvgDailyFocusMin > 0 ? t('ui.focus.statsPage.vsPrev', { pct: `${delta >= 0 ? '+' : ''}${delta}` }) : undefined,
            subTone: delta > 0 ? 'workout' : delta < 0 ? 'danger' : 'tertiary',
          },
          {
            label: t('ui.focus.statsPage.completion'),
            value: `${a.completionRatePct}%`,
            sub: t('ui.focus.statsPage.goalDays', { met: a.goalDaysMet, days: daysInPeriod }),
          },
          {
            label: t('ui.focus.statsPage.streak'),
            value: t('ui.focus.statsPage.days', { count: streak.current }),
            sub: t('ui.focus.statsPage.best', { count: streak.best }),
          },
        ]}
      />

      <Section title={period === '12m' ? t('ui.focus.statsPage.perMonth') : t('ui.focus.statsPage.perDay')} first>
        <BarChart
          data={sessionsSeries}
          width={W}
          color={c.focus}
          // The goal counts sessions, so the monthly minutes chart has no goal line.
          goal={period === '12m' ? null : dailyGoal}
          accessibilityLabel={t('ui.focus.statsPage.perDay')}
        />
      </Section>

      <Section title={t('ui.focus.statsPage.missed')}>
        <Card>
          <View style={{ flexDirection: 'row', gap: 24 }}>
            <View>
              <Txt variant="footnote" tone="secondary">{t('ui.focus.statsPage.abandoned')}</Txt>
              <Txt num style={{ fontSize: 22, fontWeight: '700', color: a.abandoned > 0 ? c.danger : c.text }}>{a.abandoned}</Txt>
            </View>
            <View>
              <Txt variant="footnote" tone="secondary">{t('ui.focus.statsPage.interruptions')}</Txt>
              <Txt num style={{ fontSize: 22, fontWeight: '700' }}>{a.interruptions}</Txt>
            </View>
          </View>
          {a.abandoned > 0 ? (
            <View style={{ marginTop: 12 }}>
              <BarChart data={abandonedByHour} width={W - 28} height={100} color={c.danger} labelEvery={1} />
            </View>
          ) : null}
          <Txt variant="footnote" tone="secondary" oneLine={false} style={{ marginTop: 10 }}>
            {a.worstHour !== null
              ? t('ui.focus.statsPage.worstHour', { from: hour(a.worstHour), to: hour((a.worstHour + 1) % 24) })
              : t('ui.focus.statsPage.noMisses')}
          </Txt>
        </Card>
      </Section>

      <Section title={t('ui.focus.statsPage.bestHours')}>
        <Card>
          <BarChart data={focusByHour} width={W - 28} height={110} color={c.focus} labelEvery={1} />
          {a.bestHour !== null ? (
            <Txt variant="footnote" tone="secondary" oneLine={false} style={{ marginTop: 8 }}>
              {t('ui.focus.statsPage.bestHour', { hour: hour(a.bestHour) })}
              {weekday ? ` ${t('ui.focus.statsPage.bestWeekday', { day: weekday })}` : ''}
            </Txt>
          ) : null}
        </Card>
      </Section>

      {tasks.length > 0 ? (
        <Section title={t('ui.focus.statsPage.byTask')}>
          <Card>
            <ShareBar parts={tasks.map((x) => ({ value: x.focusMin, color: x.color }))} />
          </Card>
          <Group style={{ marginTop: 8 }}>
            {tasks.map((x, i) => (
              <Row
                key={`${x.taskId ?? 'free'}-${i}`}
                titleNode={
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: x.color }} />
                    <Txt variant="body" style={{ flexShrink: 1 }}>{x.title ?? t('ui.focus.statsPage.freeFocus')}</Txt>
                  </View>
                }
                sub={x.estimated ? t('ui.focus.statsPage.estimateVs', { done: x.totalCompleted ?? x.completed, est: x.estimated }) : undefined}
                value={min(x.focusMin)}
              />
            ))}
          </Group>
        </Section>
      ) : null}

      <Section title={t('ui.focus.statsPage.calendar')}>
        <FocusCalendar />
      </Section>

      {life.firstDate ? (
        <Card style={{ marginTop: 18 }}>
          <Txt variant="calloutStrong" oneLine={false}>
            {t('ui.focus.statsPage.lifetime', {
              hours: Math.round(life.totalFocusMs / 360_000) / 10,
              date: formatDate(fromCalendarDateKey(life.firstDate), locale, { day: 'numeric', month: 'long', year: 'numeric' }),
            })}
          </Txt>
          <Txt variant="footnote" tone="secondary">{t('ui.focus.statsPage.lifetimeSessions', { count: life.completed })}</Txt>
        </Card>
      ) : null}

      <Group style={{ marginTop: 18 }}>
        <Row icon={History} title={t('ui.focus.statsPage.history')} chevron onPress={() => router.push('/focus/history')} testID="focus-open-history" />
      </Group>
    </Screen>
  );
}
