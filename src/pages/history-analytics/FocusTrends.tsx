import { router } from 'expo-router';
import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useWindowDimensions } from 'react-native';
import { useFocusStore } from '@/app/store/useFocusStore';
import { getFocusPeriodAnalytics, getFocusWaterSynergy, type FocusPeriod } from '@/entities/focus';
import { readAt } from '@/shared/lib/readAt';
import { useTheme } from '@/shared/theme/ThemeContext';
import { withAlpha } from '@/shared/theme/tokens';
import { BarChart } from '@/shared/ui/charts';
import { Card, LinkButton, Section, Txt } from '@/shared/ui/kit';

/** History › Trends: focus minutes for the period and how focus relates to water. */
export function FocusTrends({ period, todayLogicalDate }: { period: FocusPeriod; todayLogicalDate: string }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const c = tokens.c;
  const { width } = useWindowDimensions();
  const revision = useFocusStore((s) => s.revision);
  const a = useMemo(() => readAt(revision, () => getFocusPeriodAnalytics(period, todayLogicalDate)), [revision, period, todayLogicalDate]);
  const syn = useMemo(() => readAt(revision, () => getFocusWaterSynergy(period, todayLogicalDate)), [revision, period, todayLogicalDate]);

  let synergy = t('ui.focus.trends.synergyNeedData');
  if (syn.sampleDays >= 3 && syn.avgFocusOnGoalMetDaysMin > 0 && syn.avgFocusOnOtherDaysMin > 0) {
    const pct = Math.round(((syn.avgFocusOnGoalMetDaysMin - syn.avgFocusOnOtherDaysMin) / syn.avgFocusOnOtherDaysMin) * 100);
    synergy =
      Math.abs(pct) < 5
        ? t('ui.focus.trends.synergySame')
        : pct > 0
          ? t('ui.focus.trends.synergyMore', { pct })
          : t('ui.focus.trends.synergyLess', { pct: Math.abs(pct) });
  }

  return (
    <>
      <Section
        title={t('ui.focus.statsPage.perDay')}
        action={<LinkButton label={t('ui.focus.stats')} onPress={() => router.push('/focus/stats')} />}
      >
        <BarChart
          data={a.series.map((s) => ({ value: s.focusMin, label: s.label, color: s.goalMet ? c.focus : withAlpha(c.focus, 0.45) }))}
          width={width - 36}
          color={c.focus}
          accessibilityLabel={t('ui.focus.statsPage.perDay')}
        />
      </Section>
      <Section title={t('ui.focus.trends.synergyTitle')}>
        <Card>
          <Txt variant="callout" oneLine={false}>{synergy}</Txt>
        </Card>
      </Section>
    </>
  );
}
