import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View, useWindowDimensions } from 'react-native';
import Svg, { Line, Rect, Text as SvgText } from 'react-native-svg';
import { useHydroTempoStore } from '@/app/store/useHydroTempoStore';
import { useShallow } from 'zustand/react/shallow';
import { getPeriodAnalytics } from '@/entities/goal';
import { useFormat } from '@/shared/lib/useFormat';
import { useTheme } from '@/shared/theme/ThemeContext';
import { withAlpha } from '@/shared/theme/tokens';
import { Group, Row, Section, Segmented, Txt } from '@/shared/ui/kit';
import { readAt } from '@/shared/lib/readAt';
import { FocusTrends } from './FocusTrends';

type Period = '7d' | '30d' | '12m';

/** Trends: the period changes data, labels and indicators. Bars use real analytics. */
export function TrendsView() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const c = tokens.c;
  const f = useFormat();
  const { width } = useWindowDimensions();
  const { todayLogicalDate, streaks, dataRevision } = useHydroTempoStore(
    useShallow((s) => ({
      todayLogicalDate: s.todayLogicalDate,
      streaks: s.streaks,
      dataRevision: s.dataRevision,
    })),
  );
  const [period, setPeriod] = useState<Period>('7d');
  const a = useMemo(() => {
    return readAt(dataRevision, () => {
      return getPeriodAnalytics(period, todayLogicalDate);
    });
  }, [period, todayLogicalDate, dataRevision]);

  const W = width - 36;
  const H = 140;
  const n = Math.max(1, a.series.length);
  const bw = W / n;
  const gap = n > 12 ? 2 : n > 7 ? 5 : 8;
  const goalMl = a.series.length ? a.series[a.series.length - 1]!.waterGoalMl : 0;
  const maxW = Math.max(1000, goalMl * 1.25, ...a.series.map((s) => s.waterMl));
  const maxM = Math.max(30, ...a.series.map((s) => s.workoutMinutes));
  const showLabel = (i: number) => (n <= 12 ? true : i % 7 === 0);
  const gy = H - 20 - (goalMl / maxW) * (H - 30);
  const delta = Math.round(a.waterDeltaPct);
  const vsKey = period === '7d' ? 'ui.history.vsWeek' : period === '30d' ? 'ui.history.vs30' : 'ui.history.vsYear';

  const kpi = (label: string, value: string, sub: string) => (
    <View style={{ width: '48%' }}>
      <Txt variant="footnote" tone="secondary">
        {label}
      </Txt>
      <Txt num style={{ fontSize: 24, fontWeight: '700' }}>
        {value}
      </Txt>
      <Txt variant="caption" tone="tertiary">
        {sub}
      </Txt>
    </View>
  );
  const bars = (values: number[], max: number, color: (v: number) => string) =>
    values.map((v, i) => {
      const h = Math.max(0, (v / max) * (H - 30));
      return <Rect key={i} x={i * bw + gap / 2} y={H - 20 - h} width={Math.max(1, bw - gap)} height={h} rx={n > 12 ? 1.5 : 3} fill={color(v)} />;
    });
  const labels = a.series.map((s, i) =>
    showLabel(i) ? (
      <SvgText key={`l${i}`} x={i * bw + bw / 2} y={H - 4} textAnchor="middle" fontSize={11} fill={c.text3}>
        {s.label}
      </SvgText>
    ) : null,
  );
  const activeH = Math.round(a.totalWorkoutMinutes);

  return (
    <>
      <View style={{ marginTop: 14 }}>
        <Segmented
          options={[
            { value: '7d' as Period, label: t('ui.history.p7') },
            { value: '30d' as Period, label: t('ui.history.p30') },
            { value: '12m' as Period, label: t('ui.history.p12') },
          ]}
          value={period}
          onChange={setPeriod}
        />
      </View>
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          rowGap: 16,
          marginVertical: 18,
          marginHorizontal: 2,
        }}
      >
        {kpi(t('ui.history.avgWater'), f.vol(a.avgDailyWaterMl), t(vsKey, { delta: `${delta >= 0 ? '+' : ''}${delta}%` }))}
        {kpi(t('ui.history.activeTime'), f.human(activeH * 60), t('ui.history.sessions', { count: a.workoutSessionsCompleted }))}
        {kpi(
          t('ui.history.waterStreak'),
          t('ui.history.days', { count: streaks.hydrationCurrentStreak }),
          t('ui.history.best', { count: streaks.hydrationBestStreak }),
        )}
        {kpi(
          t('ui.history.workoutStreak'),
          t('ui.history.days', { count: streaks.workoutCurrentStreak }),
          t('ui.history.best', { count: streaks.workoutBestStreak }),
        )}
      </View>

      <Section title={period === '12m' ? t('ui.history.waterPerMonth') : t('ui.history.waterPerDay')}>
        <Svg width={W} height={H} accessibilityLabel={t('ui.history.waterChartA11y')}>
          {bars(
            a.series.map((s) => s.waterMl),
            maxW,
            (v) => (v >= goalMl && goalMl > 0 ? c.water : withAlpha(c.water, 0.45)),
          )}
          {labels}
          {goalMl > 0 ? (
            <>
              <Line x1={0} x2={W} y1={gy} y2={gy} stroke={c.text2} strokeDasharray="4 4" strokeWidth={1} />
              <SvgText x={W - 2} y={gy - 4} textAnchor="end" fontSize={11} fill={c.text2}>
                {t('ui.history.goalLine', { goal: f.vol(goalMl) })}
              </SvgText>
            </>
          ) : null}
        </Svg>
      </Section>

      <Section title={t('ui.history.workoutMinutes')}>
        <Svg width={W} height={H} accessibilityLabel={t('ui.history.workoutChartA11y')}>
          {bars(
            a.series.map((s) => s.workoutMinutes),
            maxM,
            () => c.workout,
          )}
          {labels}
        </Svg>
      </Section>

      <FocusTrends period={period} todayLogicalDate={todayLogicalDate} />

      <Section title={t('ui.history.synergy')}>
        <Group>
          <Row title={t('ui.history.withWorkout')} value={f.vol(a.avgWaterOnWorkoutDaysMl)} />
          <Row title={t('ui.history.withoutWorkout')} value={f.vol(a.avgWaterOnNonWorkoutDaysMl)} />
        </Group>
      </Section>
    </>
  );
}
