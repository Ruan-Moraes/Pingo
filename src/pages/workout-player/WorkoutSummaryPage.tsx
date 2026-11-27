import { useLocalSearchParams, useRouter } from 'expo-router';
import { Check, Droplet, Flame, Moon, Pause, Plus } from '@/shared/ui/icons';
import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useHydroTempoStore } from '@/app/store/useHydroTempoStore';
import { useShallow } from 'zustand/react/shallow';
import { getSessionById } from '@/entities/workout-session';
import { useFormat } from '@/shared/lib/useFormat';
import { useTheme } from '@/shared/theme/ThemeContext';
import { withAlpha } from '@/shared/theme/tokens';
import { Bar, Button, Card, Screen, Section, Tile, Txt, useIsland } from '@/shared/ui/kit';
import { useWeekStrip } from '@/pages/today-overview/useWeekStrip';
import { Timeline } from '@/pages/workouts-list/timeline';

/**
 * Post-workout summary (`SCR-07`): result card (time, sets, % of plan + timeline), weekly impact,
 * and the ACSM water bonus as one clear action with Undo.
 */
export function WorkoutSummaryPage() {
  const { t } = useTranslation();
  const router = useRouter();
  const { sessionId, bonus, water } = useLocalSearchParams<{
    sessionId: string;
    bonus?: string;
    water?: string;
  }>();
  const { tokens } = useTheme();
  const c = tokens.c;
  const f = useFormat();
  const island = useIsland();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const {
    settings,
    workouts,
    recentQuickTimers,
    todayHydration,
    workoutGoalProgress: wg,
    streaks,
    applyPostWorkoutWaterBonus,
    undoPostWorkoutWaterBonus,
    saveWorkout,
  } = useHydroTempoStore(
    useShallow((s) => ({
      settings: s.settings,
      workouts: s.workouts,
      recentQuickTimers: s.recentQuickTimers,
      todayHydration: s.todayHydration,
      workoutGoalProgress: s.workoutGoalProgress,
      streaks: s.streaks,
      applyPostWorkoutWaterBonus: s.applyPostWorkoutWaterBonus,
      undoPostWorkoutWaterBonus: s.undoPostWorkoutWaterBonus,
      saveWorkout: s.saveWorkout,
    })),
  );
  const week = useWeekStrip();

  const session = useMemo(() => (sessionId ? getSessionById(sessionId) : null), [sessionId]);
  const bonusMl = Number(bonus ?? 0);
  const waterMl = Number(water ?? 0);
  const [applied, setApplied] = useState(settings.postWorkoutBonusMode === 'AUTO');
  const [savedQuick, setSavedQuick] = useState(false);

  const scale = useSharedValue(1);
  useEffect(() => {
    if (!reduce) scale.value = withRepeat(withSequence(withTiming(1.07, { duration: 350 }), withTiming(1, { duration: 350 })), 2);
  }, [reduce, scale]);
  const pulse = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const done = () => router.replace('/(tabs)');
  const dock = (
    <View
      style={{
        paddingTop: 10,
        paddingHorizontal: 18,
        paddingBottom: Math.max(insets.bottom, 16) + 10,
      }}
    >
      <Button label={t('common.done')} block onPress={done} testID="summary-done-btn" />
    </View>
  );
  if (!session) return <Screen dock={dock}>{null}</Screen>;

  const partial = session.status !== 'COMPLETED';
  const pct = session.plannedDurationMs > 0 ? Math.min(100, Math.round((session.effectiveActiveMs / session.plannedDurationMs) * 100)) : 100;
  const mins = Math.max(1, Math.round(session.effectiveActiveMs / 60_000));
  const workout = session.workoutId ? workouts.find((w) => w.id === session.workoutId) : null;
  const endedAt = new Date(session.endedAt);
  const showBonus = bonusMl > 0 && settings.postWorkoutBonusMode !== 'OFF';

  const stat = (v: string, label: string, sub?: string) => (
    <View style={{ flex: 1, minWidth: 0 }}>
      <Txt variant="footnote" tone="secondary">
        {label}
      </Txt>
      <Txt
        num
        style={{
          fontSize: 24,
          fontWeight: '700',
          letterSpacing: -0.5,
          marginTop: 2,
        }}
      >
        {v}
      </Txt>
      {sub ? (
        <Txt variant="caption" tone="tertiary" num>
          {sub}
        </Txt>
      ) : null}
    </View>
  );

  return (
    <Screen testID="workout-summary-screen" dock={dock} edges={['top', 'left', 'right']}>
      <View style={{ alignItems: 'center', paddingTop: 22, paddingBottom: 6 }}>
        <Animated.View style={partial ? null : pulse}>
          <View
            style={{
              width: 64,
              height: 64,
              borderRadius: 32,
              backgroundColor: partial ? withAlpha(c.warning, 0.16) : c.workoutSoft,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {partial ? <Pause size={30} color={c.warning} strokeWidth={2} /> : <Check size={30} color={c.workout} strokeWidth={2.2} />}
          </View>
        </Animated.View>
        <Txt variant="title2" accessibilityRole="header" style={{ marginTop: 12, marginBottom: 2 }}>
          {partial ? t('ui.summary.saved') : t('ui.summary.done')}
        </Txt>
        <Txt variant="callout" tone="secondary">
          {t('ui.summary.when', {
            name: session.workoutNameSnapshot,
            time: f.time(endedAt),
          })}
        </Txt>
      </View>

      <Card style={{ marginTop: 14 }}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {stat(
            f.mmss(session.effectiveActiveMs / 1000),
            t('ui.summary.activeTime'),
            session.plannedDurationMs > 0
              ? t('ui.summary.ofPlanned', {
                  time: f.mmss(session.plannedDurationMs / 1000),
                })
              : undefined,
          )}
          {stat(`${session.completedSets}/${session.totalSets}`, t('ui.summary.sets'), partial ? t('ui.summary.partial') : t('ui.summary.all'))}
          {stat(
            `${pct}%`,
            t('ui.summary.ofPlan'),
            session.totalPausedMs > 0
              ? t('ui.summary.pause', {
                  time: f.mmss(session.totalPausedMs / 1000),
                })
              : t('ui.summary.noPauses'),
          )}
        </View>
        <View style={{ marginTop: 14 }}>
          <Bar progress={pct / 100} color={partial ? c.warning : c.workout} track={c.sunken} />
        </View>
        {workout ? <Timeline blocks={workout.blocks} height={10} style={{ marginTop: 12 }} /> : null}
        {waterMl > 0 ? (
          <View
            style={{
              flexDirection: 'row',
              gap: 6,
              alignItems: 'center',
              marginTop: 12,
            }}
          >
            <Droplet size={14} color={c.water} strokeWidth={2} />
            <Txt variant="footnote" tone="secondary">
              {t('ui.summary.waterDuring', { volume: f.vol(waterMl) })}
            </Txt>
          </View>
        ) : null}
      </Card>

      <Section title={t('ui.summary.week')}>
        <Card>
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'baseline',
              marginBottom: 12,
            }}
          >
            <Txt variant="body" tone="secondary" style={{ flexShrink: 1 }}>
              <Txt num style={{ fontSize: 20, fontWeight: '700' }}>
                {wg.doneValue}
              </Txt>{' '}
              {t('ui.today.ofSessionsWeek', { target: wg.targetValue })}
            </Txt>
            <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>
              <Flame size={14} color={c.text2} strokeWidth={2} />
              <Txt variant="footnote" tone="secondary">
                {t('ui.today.streakDays', {
                  count: streaks.workoutCurrentStreak,
                })}
              </Txt>
            </View>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            {week.map((d) => {
              const isDone = d.state === 'done' || d.state === 'partial';
              return (
                <View key={d.dateKey} style={{ alignItems: 'center', gap: 5 }}>
                  <Txt
                    variant="caption"
                    style={{
                      color: d.isToday ? c.text : c.text3,
                      fontWeight: d.isToday ? '700' : '500',
                    }}
                  >
                    {d.letter}
                  </Txt>
                  <View
                    style={{
                      width: 26,
                      height: 26,
                      borderRadius: 13,
                      borderWidth: 2,
                      borderColor: isDone ? c.workout : c.line,
                      backgroundColor: d.state === 'done' ? c.workout : d.state === 'partial' ? c.workoutSoft : 'transparent',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {isDone ? (
                      <Check size={13} color={d.state === 'done' ? tokens.brand.onAccent : c.workout} strokeWidth={2.4} />
                    ) : d.state === 'rest' ? (
                      <Moon size={12} color={c.text3} strokeWidth={2} />
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>
        </Card>
      </Section>

      {showBonus ? (
        <Section title={t('ui.summary.hydration')}>
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Tile icon={applied ? Check : Droplet} bg={c.waterSoft} fg={c.water} size={42} iconSize={20} r={12} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt variant="calloutStrong">{applied ? t('ui.summary.addedToGoal', { volume: f.vol(bonusMl) }) : t('ui.summary.replenish')}</Txt>
              <Txt variant="footnote" tone="secondary">
                {applied
                  ? t('ui.summary.goalNow', {
                      volume: f.vol(todayHydration.totalGoalMl),
                    })
                  : t('ui.summary.acsm', { minutes: mins })}
              </Txt>
            </View>
            {applied ? (
              <Button
                label={t('common.undo')}
                kind="plain"
                size="sm"
                onPress={() => {
                  undoPostWorkoutWaterBonus(bonusMl, session.logicalDate);
                  setApplied(false);
                }}
              />
            ) : (
              <Button
                label={`+${f.vol(bonusMl)}`}
                kind="tonal"
                size="sm"
                icon={Plus}
                testID="summary-apply-bonus"
                onPress={() => {
                  applyPostWorkoutWaterBonus(bonusMl, session.logicalDate);
                  setApplied(true);
                }}
              />
            )}
          </Card>
          {session.effectiveActiveMs >= 60 * 60_000 ? (
            <Txt variant="footnote" tone="tertiary" oneLine={false} style={{ marginTop: 8, marginHorizontal: 4 }}>
              {t('workouts.summary.electrolyteTip')}
            </Txt>
          ) : null}
        </Section>
      ) : null}

      {session.isQuickTimer && !savedQuick ? (
        <View style={{ marginTop: 10 }}>
          <Button
            label={t('ui.summary.saveAsWorkout')}
            kind="plain"
            icon={Plus}
            block
            onPress={() => {
              // Rebuild the real structure from the quick timer that was just run, when known.
              const q = recentQuickTimers.find((r) => r.mode === session.quickTimerMode);
              const block =
                q && q.mode !== 'STOPWATCH'
                  ? {
                      name: session.workoutNameSnapshot,
                      blockMode: q.setsCount > 1 ? ('INTERVAL' as const) : ('CONTINUOUS' as const),
                      prepDurationMs: q.prepSeconds * 1000,
                      workDurationMs: q.workSeconds * 1000,
                      restDurationMs: q.restSeconds * 1000,
                      setsCount: q.setsCount,
                      cyclesCount: 1,
                      cycleRestDurationMs: 0,
                      blockRestDurationMs: 0,
                      exercises: [],
                    }
                  : {
                      name: session.workoutNameSnapshot,
                      blockMode: 'CONTINUOUS' as const,
                      prepDurationMs: 10_000,
                      workDurationMs: Math.max(30_000, session.effectiveActiveMs),
                      restDurationMs: 0,
                      setsCount: 1,
                      cyclesCount: 1,
                      cycleRestDurationMs: 0,
                      blockRestDurationMs: 0,
                      exercises: [],
                    };
              saveWorkout({
                name: session.workoutNameSnapshot,
                category: session.categorySnapshot,
                blocks: [block],
              });
              setSavedQuick(true);
              island.show({
                title: t('ui.summary.savedToMine'),
                tone: 'success',
              });
            }}
          />
        </View>
      ) : null}
    </Screen>
  );
}
