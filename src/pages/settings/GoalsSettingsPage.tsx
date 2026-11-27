import { ChevronRight, Droplet, Minus, Plus, Target } from '@/shared/ui/icons';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { useHydroTempoStore } from '@/app/store/useHydroTempoStore';
import { useShallow } from 'zustand/react/shallow';
import type { PostWorkoutBonusMode } from '@/entities/app-settings';
import type { WorkoutGoalType } from '@/entities/goal';
import { getActiveHydrationGoalConfig } from '@/entities/hydration-log';
import type { WorkoutCompletionCriteria } from '@/entities/workout-session';
import { calculateScientificHydrationGoal } from '@/features/calculate-hydration-goal';
import { useFormat } from '@/shared/lib/useFormat';
import { useTheme } from '@/shared/theme/ThemeContext';
import { Card, Group, GroupBlock, Header, Pill, Row, Screen, Section, Segmented, Txt } from '@/shared/ui/kit';
import { Block, DaysPicker, RadioRows } from './settingsKit';
import { readAt } from '@/shared/lib/readAt';

/** Goals: summary card, water (auto/manual + "how we calculate"), post-workout bonus, workout goal, rest days. */
export function GoalsSettingsPage() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const c = tokens.c;
  const f = useFormat();
  const {
    profile,
    settings,
    todayLogicalDate,
    dataRevision,
    workoutGoalProgress: wg,
    setHydrationGoal,
    saveSettings,
    saveWorkoutGoalConfig,
  } = useHydroTempoStore(
    useShallow((s) => ({
      profile: s.profile,
      settings: s.settings,
      todayLogicalDate: s.todayLogicalDate,
      dataRevision: s.dataRevision,
      workoutGoalProgress: s.workoutGoalProgress,
      setHydrationGoal: s.setHydrationGoal,
      saveSettings: s.saveSettings,
      saveWorkoutGoalConfig: s.saveWorkoutGoalConfig,
    })),
  );
  const [calcOpen, setCalcOpen] = useState(false);
  const cfg = useMemo(() => {
    return readAt(dataRevision, () => {
      return getActiveHydrationGoalConfig(todayLogicalDate);
    });
  }, [todayLogicalDate, dataRevision]);
  const calc = useMemo(
    () =>
      calculateScientificHydrationGoal({
        weightGrams: profile.weightGrams,
        biologicalSex: profile.biologicalSex,
        birthYear: profile.birthYear,
        activityLevel: profile.activityLevel,
      }),
    [profile],
  );
  const auto = cfg.mode === 'CALCULATED';
  const g = wg.goal;
  const sessions = g.goalType.endsWith('SESSIONS');
  const weekly = g.goalType.startsWith('WEEKLY');
  const restCount = [0, 1, 2, 3, 4, 5, 6].filter((d) => g.restDaysMask & (1 << d)).length;
  const saveGoal = (
    patch: Partial<{
      goalType: WorkoutGoalType;
      targetValue: number;
      completionCriteria: WorkoutCompletionCriteria;
      restDaysMask: number;
    }>,
  ) =>
    saveWorkoutGoalConfig({
      goalType: patch.goalType ?? g.goalType,
      targetValue: patch.targetValue ?? g.targetValue,
      completionCriteria: patch.completionCriteria ?? g.completionCriteria,
      minValidMinutes: g.minValidMinutes,
      restDaysMask: patch.restDaysMask ?? g.restDaysMask,
    });
  const typeOf = (s: boolean, w: boolean): WorkoutGoalType => `${w ? 'WEEKLY' : 'DAILY'}_${s ? 'SESSIONS' : 'MINUTES'}` as WorkoutGoalType;
  const step = sessions ? 1 : weekly ? 15 : 5;
  const max = sessions ? (weekly ? 14 : 3) : weekly ? 1200 : 240;

  const bigStepper = (value: string, onMinus: () => void, onPlus: () => void, minusLabel: string, plusLabel: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Pressable
        onPress={onMinus}
        accessibilityRole="button"
        accessibilityLabel={minusLabel}
        style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          backgroundColor: c.sunken,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Minus size={18} color={c.text} strokeWidth={2} />
      </Pressable>
      <Txt
        num
        style={{
          fontSize: 30,
          fontWeight: '700',
          letterSpacing: -0.6,
          minWidth: 100,
          textAlign: 'center',
        }}
      >
        {value}
      </Txt>
      <Pressable
        onPress={onPlus}
        accessibilityRole="button"
        accessibilityLabel={plusLabel}
        style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          backgroundColor: c.sunken,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Plus size={18} color={c.text} strokeWidth={2} />
      </Pressable>
    </View>
  );

  return (
    <Screen testID="settings-goals-screen">
      <Header title={t('ui.settings.pages.goals')} back />
      <Card style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
            <Droplet size={15} color={c.water} strokeWidth={2} />
            <Txt variant="footnote" tone="secondary">
              {t('ui.history.water')}
            </Txt>
          </View>
          <Txt num style={{ fontSize: 24, fontWeight: '700', marginTop: 4 }}>
            {f.vol(cfg.baseGoalMl)}
            <Txt variant="footnote" tone="secondary" style={{ fontWeight: '500' }}>
              {' '}
              /{t('ui.settings.day')}
            </Txt>
          </Txt>
          <Pill
            label={auto ? t('ui.settings.automatic') : t('ui.settings.manual')}
            bg={c.waterSoft}
            fg={c.water}
            style={{ alignSelf: 'flex-start', marginTop: 6 }}
          />
        </View>
        <View
          style={{
            flex: 1,
            minWidth: 0,
            borderLeftWidth: 1,
            borderLeftColor: c.line,
            paddingLeft: 12,
          }}
        >
          <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
            <Target size={15} color={c.workout} strokeWidth={2} />
            <Txt variant="footnote" tone="secondary">
              {t('ui.history.workout')}
            </Txt>
          </View>
          <Txt num style={{ fontSize: 24, fontWeight: '700', marginTop: 4 }}>
            {g.targetValue}
            <Txt variant="footnote" tone="secondary" style={{ fontWeight: '500' }}>
              {' '}
              {sessions ? t('ui.settings.sessionsUnit', { count: g.targetValue }) : 'min'}/{weekly ? t('ui.settings.perWeek') : t('ui.settings.day')}
            </Txt>
          </Txt>
          <Pill
            label={t('ui.settings.restDaysCount', { count: restCount })}
            bg={c.workoutSoft}
            fg={c.workout}
            style={{ alignSelf: 'flex-start', marginTop: 6 }}
          />
        </View>
      </Card>

      <Section title={t('ui.settings.waterGoal')}>
        <Group>
          <GroupBlock>
            <Segmented
              options={[
                { value: 'auto', label: t('ui.settings.automatic') },
                { value: 'manual', label: t('ui.settings.manual') },
              ]}
              value={auto ? 'auto' : 'manual'}
              onChange={(v) =>
                v === 'auto' ? setHydrationGoal(calc.suggestedFluidGoalMl, 'ml', 'CALCULATED') : setHydrationGoal(cfg.baseGoalMl, 'ml', 'MANUAL')
              }
            />
          </GroupBlock>
          {auto ? (
            <Row
              title={t('ui.settings.howWeCalc')}
              sub={t('ui.settings.byProfile')}
              value={f.vol(calc.suggestedFluidGoalMl)}
              right={
                <View
                  style={{
                    transform: [{ rotate: calcOpen ? '90deg' : '0deg' }],
                  }}
                >
                  <ChevronRight size={18} color={c.text3} strokeWidth={2} />
                </View>
              }
              onPress={() => setCalcOpen((v) => !v)}
            />
          ) : (
            <GroupBlock
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <Txt variant="body">{t('ui.settings.dailyValue')}</Txt>
              {bigStepper(
                f.vol(cfg.baseGoalMl),
                () => setHydrationGoal(Math.max(1200, cfg.baseGoalMl - 100), 'ml', 'MANUAL'),
                () => setHydrationGoal(Math.min(6000, cfg.baseGoalMl + 100), 'ml', 'MANUAL'),
                t('ui.custom.less', { step: f.vol(100) }),
                t('ui.custom.more', { step: f.vol(100) }),
              )}
            </GroupBlock>
          )}
          {auto && calcOpen ? (
            <GroupBlock style={{ gap: 6 }}>
              {[
                [calc.usedWeightFallback ? t('ui.settings.calcFallback') : t('ui.settings.calcTotal'), f.vol(calc.totalWaterIntakeMl)],
                [t('ui.settings.calcFood'), `−${f.vol(calc.solidFoodDeductionMl)}`],
                [
                  t('ui.settings.calcRoutine', {
                    level: t(`ui.settings.activity.${profile.activityLevel}`).toLowerCase(),
                  }),
                  `+${f.vol(calc.routineAdjustmentMl)}`,
                ],
                [t('ui.settings.calcGoal'), f.vol(calc.suggestedFluidGoalMl)],
              ].map(([l, v], i) => (
                <View
                  key={i}
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    gap: 12,
                  }}
                >
                  <Txt variant="footnote" tone={i === 3 ? 'primary' : 'secondary'} style={{ flex: 1 }}>
                    {l}
                  </Txt>
                  <Txt variant="footnoteStrong" num>
                    {v}
                  </Txt>
                </View>
              ))}
              <Txt variant="footnote" tone="tertiary" oneLine={false} style={{ marginTop: 4 }}>
                {t('hydration.calculator.disclaimer')}
              </Txt>
            </GroupBlock>
          ) : null}
        </Group>
      </Section>

      <Section title={t('ui.settings.afterWorkout')}>
        <Group>
          <RadioRows
            options={(['ASK', 'AUTO', 'OFF'] as PostWorkoutBonusMode[]).map((m) => ({
              value: m,
              label: t(`ui.settings.bonus.${m}`),
              sub: t(`ui.settings.bonusSub.${m}`),
            }))}
            value={settings.postWorkoutBonusMode}
            onChange={(m) => void saveSettings({ postWorkoutBonusMode: m })}
          />
        </Group>
      </Section>

      <Section title={t('ui.settings.workoutGoal')}>
        <Group>
          <Block title={t('ui.settings.measureBy')}>
            <Segmented
              options={[
                { value: 'S', label: t('ui.settings.sessions') },
                { value: 'M', label: t('ui.settings.minutes') },
              ]}
              value={sessions ? 'S' : 'M'}
              onChange={(v) =>
                saveGoal({
                  goalType: typeOf(v === 'S', weekly),
                  targetValue: v === 'S' ? (weekly ? 4 : 1) : weekly ? 150 : 30,
                })
              }
            />
          </Block>
          <Block title={t('ui.settings.period')}>
            <Segmented
              options={[
                { value: 'W', label: t('ui.settings.week') },
                { value: 'D', label: t('ui.settings.dayCap') },
              ]}
              value={weekly ? 'W' : 'D'}
              onChange={(v) =>
                saveGoal({
                  goalType: typeOf(sessions, v === 'W'),
                  targetValue: sessions ? (v === 'W' ? 4 : 1) : v === 'W' ? 150 : 30,
                })
              }
            />
          </Block>
          <GroupBlock
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <Txt variant="body">{t('ui.settings.target')}</Txt>
            {bigStepper(
              String(g.targetValue),
              () => saveGoal({ targetValue: Math.max(step, g.targetValue - step) }),
              () => saveGoal({ targetValue: Math.min(max, g.targetValue + step) }),
              t('ui.quick.decrease'),
              t('ui.quick.increase'),
            )}
          </GroupBlock>
        </Group>
      </Section>

      <Section title={t('ui.settings.countsWhen')}>
        <Group>
          <RadioRows
            options={(['PCT_80', 'STRICT_100', 'MIN_MINUTES'] as WorkoutCompletionCriteria[]).map((m) => ({
              value: m,
              label: t(`ui.settings.criteria.${m}`, { min: g.minValidMinutes }),
              sub: t(`ui.settings.criteriaSub.${m}`, {
                min: g.minValidMinutes,
              }),
            }))}
            value={g.completionCriteria}
            onChange={(m) => saveGoal({ completionCriteria: m })}
          />
        </Group>
      </Section>

      <Section title={t('ui.settings.restDays')} note={t('ui.settings.restDaysNote')}>
        <Group>
          <GroupBlock>
            <DaysPicker
              mask={g.restDaysMask}
              firstDay={settings.firstDayOfWeek}
              locale={f.locale}
              label={t('ui.settings.restDays')}
              onToggle={(d) => saveGoal({ restDaysMask: g.restDaysMask ^ (1 << d) })}
            />
          </GroupBlock>
        </Group>
      </Section>
    </Screen>
  );
}
