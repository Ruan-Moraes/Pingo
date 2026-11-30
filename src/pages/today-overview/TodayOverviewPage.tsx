import { useFocusEffect, useRouter } from 'expo-router';
import { AlertTriangle, Bell, BellOff, CalendarDays, Check, Coffee, Droplet, Flame, Moon, Play, X, Zap } from '@/shared/ui/icons';
import React, { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';
import { useHydroTempoStore } from '@/app/store/useHydroTempoStore';
import { useShallow } from 'zustand/react/shallow';
import type { HydrationContainer, HydrationLog } from '@/entities/hydration-log';
import type { QuickTimerParams } from '@/entities/workout';
import { getNotificationPermissionStatus, isWaterDiscouragedAt } from '@/features/schedule-hydration-reminders';
import { useFormat } from '@/shared/lib/useFormat';
import { isRemindersPaused } from '@/shared/lib/reminders';
import { useTheme } from '@/shared/theme/ThemeContext';
import { Button, Group, Header, IconButton, LinkButton, ListItem, Pop, Ring, Row, Screen, Section, Txt, useIsland } from '@/shared/ui/kit';
import { BeverageSheet } from './BeverageSheet';
import { CustomWaterSheet } from './CustomWaterSheet';
import { QuickLogDock } from './QuickLogDock';
import { RemindersSheet } from './RemindersSheet';
import { useWaterLogger } from './useWaterLogger';
import { useWeekStrip } from './useWeekStrip';
import { FocusTodayCard } from './FocusTodayCard';

export function TodayOverviewPage() {
  const { t } = useTranslation();
  const router = useRouter();
  const { tokens } = useTheme();
  const c = tokens.c;
  const f = useFormat();
  const island = useIsland();
  const {
    profile,
    settings,
    todayHydration: h,
    workouts,
    streaks,
    workoutGoalProgress: wg,
    nextReminderAt,
    orphanedCheckpoint,
    recentQuickTimers,
    removeHydrationEntry,
    prepareWorkoutExecution,
    prepareQuickTimerExecution,
    prepareResumeCheckpointExecution,
    savePartialOrphanedCheckpoint,
    discardOrphanedCheckpoint,
    resumeReminders,
  } = useHydroTempoStore(
    useShallow((s) => ({
      profile: s.profile,
      settings: s.settings,
      todayHydration: s.todayHydration,
      workouts: s.workouts,
      streaks: s.streaks,
      workoutGoalProgress: s.workoutGoalProgress,
      nextReminderAt: s.nextReminderAt,
      orphanedCheckpoint: s.orphanedCheckpoint,
      recentQuickTimers: s.recentQuickTimers,
      removeHydrationEntry: s.removeHydrationEntry,
      prepareWorkoutExecution: s.prepareWorkoutExecution,
      prepareQuickTimerExecution: s.prepareQuickTimerExecution,
      prepareResumeCheckpointExecution: s.prepareResumeCheckpointExecution,
      savePartialOrphanedCheckpoint: s.savePartialOrphanedCheckpoint,
      discardOrphanedCheckpoint: s.discardOrphanedCheckpoint,
      resumeReminders: s.resumeReminders,
    })),
  );
  const logger = useWaterLogger();
  const week = useWeekStrip();

  const [sheet, setSheet] = useState<null | 'custom' | 'reminders' | { bev: HydrationContainer }>(null);
  const [logsOpen, setLogsOpen] = useState(false);
  const [perm, setPerm] = useState<'granted' | 'denied' | 'undetermined'>('granted');

  useFocusEffect(
    useCallback(() => {
      void getNotificationPermissionStatus().then(setPerm);
    }, []),
  );

  const featured = workouts.find((w) => w.isFavorite) ?? workouts[0] ?? null;
  const met = h.goalMet;
  const progress = h.totalGoalMl > 0 ? h.consumedEffectiveMl / h.totalGoalMl : 0;
  const logs = [...h.logs].sort((a, b) => b.loggedAt.localeCompare(a.loggedAt));
  const shownLogs = logsOpen ? logs : logs.slice(0, 2);
  const paused = isRemindersPaused(settings.remindersPausedUntil);

  const removeLog = (l: HydrationLog) => {
    removeHydrationEntry(l.id);
    island.show({ title: t('ui.today.logRemoved'), tone: 'neutral', icon: X });
  };

  const startQuick = (q: QuickTimerParams) => {
    prepareQuickTimerExecution(q);
    router.push('/workouts/player');
  };

  /* ---------- reminder status line (never wraps) ---------- */
  const statusChip = (icon: React.ReactNode, label: string, color: string, cta: string, onPress: () => void) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 5,
          flexShrink: 1,
        }}
      >
        {icon}
        <Txt variant="footnote" style={{ color, flexShrink: 1 }}>
          {label}
        </Txt>
      </View>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        hitSlop={8}
        style={{
          borderRadius: 999,
          backgroundColor: c.accentSoft,
          paddingVertical: 4,
          paddingHorizontal: 10,
        }}
      >
        <Txt variant="footnoteStrong" style={{ color: c.accent }}>
          {cta}
        </Txt>
      </Pressable>
    </View>
  );

  let reminderLine: React.ReactNode;
  if (perm === 'denied' && settings.remindersEnabled) {
    reminderLine = statusChip(<AlertTriangle size={15} color={c.warning} strokeWidth={2} />, t('ui.today.blocked'), c.warning, t('ui.today.fix'), () =>
      router.push('/settings/audio-notifications'),
    );
  } else if (!settings.remindersEnabled) {
    reminderLine = statusChip(<BellOff size={15} color={c.text2} strokeWidth={2} />, t('ui.today.noReminders'), c.text2, t('ui.today.enable'), () =>
      setSheet('reminders'),
    );
  } else if (paused) {
    reminderLine = statusChip(<Moon size={15} color={c.text2} strokeWidth={2} />, t('ui.today.pausedUntilTomorrow'), c.text2, t('ui.today.resume'), () => {
      void resumeReminders();
      island.show({
        title: t('ui.reminders.resumedToast'),
        tone: 'success',
        icon: Bell,
      });
    });
  } else if (met && settings.stopWhenGoalMet) {
    reminderLine = (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        <Check size={15} color={c.success} strokeWidth={2} />
        <Txt variant="footnote" style={{ color: c.success }}>
          {t('ui.today.remindersDone')}
        </Txt>
      </View>
    );
  } else if (isWaterDiscouragedAt(new Date(), profile, settings)) {
    // Between the bedtime cutoff and wake-up: no reminders, and no nudge to drink.
    reminderLine = (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }} testID="today-bedtime-status">
        <Moon size={15} color={c.text2} strokeWidth={2} />
        <Txt variant="footnote" tone="secondary">
          {t('ui.today.bedtimeRest')}
        </Txt>
      </View>
    );
  } else {
    reminderLine = (
      <Pressable
        onPress={() => setSheet('reminders')}
        accessibilityRole="button"
        hitSlop={8}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          paddingVertical: 4,
        }}
        testID="today-reminder-status"
      >
        <Bell size={16} color={c.text2} strokeWidth={2} />
        <Txt variant="callout" tone="secondary" style={{ fontWeight: '500' }}>
          {t('ui.today.reminderAt')}{' '}
          <Txt variant="calloutStrong" num>
            {nextReminderAt ? f.time(nextReminderAt) : '—'}
          </Txt>
        </Txt>
      </Pressable>
    );
  }

  /* ---------- weekly goal ---------- */
  const gt = wg.goal.goalType;
  const ofLabel =
    gt === 'WEEKLY_SESSIONS'
      ? t('ui.today.ofSessionsWeek', { target: wg.targetValue })
      : gt === 'WEEKLY_MINUTES'
        ? t('ui.today.ofMinutesWeek', { target: wg.targetValue })
        : gt === 'DAILY_SESSIONS'
          ? t('ui.today.ofSessionsDay', { target: wg.targetValue })
          : t('ui.today.ofMinutesDay', { target: wg.targetValue });

  const recentLabel = (q: QuickTimerParams) => {
    const sets = q.setsCount;
    const w = f.mmss(q.workSeconds);
    if (q.mode === 'STOPWATCH') return { label: t(`ui.quick.modes.${q.mode}`), cfg: '' };
    return {
      label: t(`ui.quick.modes.${q.mode}`),
      cfg: q.restSeconds > 0 ? `${sets} × ${w} / ${f.mmss(q.restSeconds)}` : `${sets} × ${w}`,
    };
  };

  return (
    <>
      <Screen
        testID="today-overview-screen"
        dock={
          <QuickLogDock
            onLog={(ct) => logger.logContainer(ct)}
            onHold={(ct) => (settings.beverageTypesEnabled ? setSheet({ bev: ct }) : undefined)}
            onOther={() => setSheet('custom')}
          />
        }
      >
        <Header
          large
          title={profile.displayName ? t('ui.today.greetingNamed', { name: profile.displayName }) : t('ui.today.greetingDefault')}
          eyebrow={f.longDate(new Date())}
          right={<IconButton icon={CalendarDays} size={22} label={t('tabs.history')} onPress={() => router.push('/history')} />}
        />

        {orphanedCheckpoint ? (
          <View
            accessibilityRole="alert"
            style={{
              flexDirection: 'row',
              gap: 12,
              alignItems: 'flex-start',
              backgroundColor: c.surface,
              borderRadius: 16,
              padding: 14,
              marginTop: 6,
              borderLeftWidth: 3,
              borderLeftColor: c.warning,
            }}
          >
            <AlertTriangle size={22} color={c.warning} strokeWidth={2} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt variant="calloutStrong">{t('ui.today.interrupted')}</Txt>
              <Txt variant="callout" tone="secondary">
                {t('ui.today.interruptedSub', {
                  name: orphanedCheckpoint.plan.workoutName,
                  elapsed: f.human(orphanedCheckpoint.effectiveActiveMs / 1000),
                })}
              </Txt>
              <View
                style={{
                  flexDirection: 'row',
                  gap: 8,
                  marginTop: 10,
                  flexWrap: 'wrap',
                }}
              >
                <Button
                  label={t('ui.today.resume')}
                  size="sm"
                  onPress={() => {
                    if (prepareResumeCheckpointExecution()) router.push('/workouts/player');
                  }}
                />
                <Button
                  label={t('ui.today.savePartial')}
                  size="sm"
                  kind="tonal"
                  onPress={() => {
                    savePartialOrphanedCheckpoint();
                    island.show({
                      title: t('ui.today.savedPartial'),
                      tone: 'success',
                    });
                  }}
                />
                <Button
                  label={t('ui.today.discard')}
                  size="sm"
                  kind="plain"
                  onPress={() => {
                    discardOrphanedCheckpoint();
                    island.show({
                      title: t('ui.today.discarded'),
                      tone: 'neutral',
                    });
                  }}
                />
              </View>
            </View>
          </View>
        ) : null}

        {/* Hero: ring + numbers + reminder status */}
        <View
          testID="today-hydration-card"
          style={{
            flexDirection: 'row',
            gap: 18,
            alignItems: 'center',
            marginTop: orphanedCheckpoint ? 18 : 4,
          }}
        >
          <Ring
            progress={progress}
            size={104}
            stroke={10}
            color={met ? c.success : c.water}
            track={c.sunken}
            accessibilityLabel={`${Math.round(progress * 100)}%`}
          >
            {met ? <Check size={30} color={c.success} strokeWidth={2} /> : <Droplet size={30} color={c.water} strokeWidth={2} />}
          </Ring>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Pop trigger={h.consumedEffectiveMl}>
              <Txt
                num
                style={{
                  fontSize: 34,
                  fontWeight: '700',
                  letterSpacing: -1,
                  lineHeight: 38,
                }}
              >
                {f.vol(h.consumedEffectiveMl)}
              </Txt>
            </Pop>
            <Txt variant="callout" tone="secondary" style={{ marginTop: 4 }}>
              {t('ui.today.of', { goal: f.vol(h.totalGoalMl) })} ·{' '}
              {met ? (
                <Txt variant="calloutStrong" style={{ color: c.success }}>
                  {t('ui.today.goalDone')}
                </Txt>
              ) : (
                t('ui.today.pctLeft', {
                  pct: Math.round(progress * 100),
                  left: f.vol(h.remainingMl),
                })
              )}
            </Txt>
            {h.workoutBonusMl > 0 ? (
              <Txt variant="footnote" tone="tertiary" style={{ marginTop: 2 }}>
                {t('ui.today.includesBonus', {
                  bonus: f.vol(h.workoutBonusMl),
                })}
              </Txt>
            ) : null}
            <View style={{ marginTop: 8 }}>{reminderLine}</View>
          </View>
        </View>

        <Section
          title={t('ui.today.logsTitle')}
          action={
            logs.length > 2 ? (
              <LinkButton label={logsOpen ? t('ui.today.showLess') : t('ui.today.seeAll', { count: logs.length })} onPress={() => setLogsOpen((v) => !v)} />
            ) : null
          }
        >
          <Group>
            {shownLogs.length === 0 ? (
              <View style={{ padding: 18, alignItems: 'center' }}>
                <Txt variant="callout" tone="secondary" oneLine={false} style={{ textAlign: 'center' }}>
                  {t('ui.today.logsEmpty')}
                </Txt>
              </View>
            ) : (
              shownLogs.map((l, li) => {
                const time = f.time(new Date(l.loggedAt));
                return (
                  <ListItem key={l.id}>
                    <Row
                      testID={`today-log-${li}`}
                      icon={l.beverageType === 'COFFEE' ? Coffee : Droplet}
                      titleNode={
                        <Txt variant="bodyMedium" num>
                          {f.vol(l.volumeMl)}{' '}
                          <Txt variant="body" tone="secondary">
                            · {t(`ui.bev.${l.beverageType}`)}
                            {l.hydrationFactor < 1 ? ` (${Math.round(l.hydrationFactor * 100)}%)` : ''}
                          </Txt>
                        </Txt>
                      }
                      right={
                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                          <Txt variant="callout" tone="secondary" num>
                            {time}
                          </Txt>
                          <View style={{ marginRight: -10 }}>
                            <IconButton icon={X} size={16} dim={44} color={c.text3} label={t('ui.today.removeLog', { time })} onPress={() => removeLog(l)} />
                          </View>
                        </View>
                      }
                    />
                  </ListItem>
                );
              })
            )}
          </Group>
        </Section>

        {/* Weekly workout goal */}
        <Section title={t('ui.today.weekTitle')}>
          <View testID="today-workout-card">
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 12,
              }}
            >
              <Txt variant="body" tone="secondary" style={{ flexShrink: 1 }}>
                <Txt num style={{ fontSize: 24, fontWeight: '700' }}>
                  {wg.doneValue}
                </Txt>{' '}
                {ofLabel}
              </Txt>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Flame size={15} color={c.text2} strokeWidth={2} />
                <Txt variant="footnote" tone="secondary">
                  {t('ui.today.streakDays', {
                    count: streaks.workoutCurrentStreak,
                  })}
                </Txt>
              </View>
            </View>
            <View
              accessible
              accessibilityLabel={t('ui.today.weekA11y', {
                done: week.filter((d) => d.state === 'done').length,
              })}
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                marginBottom: 16,
              }}
            >
              {week.map((d) => {
                const done = d.state === 'done' || d.state === 'partial';
                const border = done ? c.workout : d.isToday ? c.accent : c.line;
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
                        width: 28,
                        height: 28,
                        borderRadius: 14,
                        borderWidth: 2,
                        borderColor: border,
                        backgroundColor: d.state === 'done' ? c.workout : d.state === 'partial' ? c.workoutSoft : 'transparent',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {done ? (
                        <Check size={14} color={d.state === 'done' ? tokens.brand.onAccent : c.workout} strokeWidth={2.4} />
                      ) : d.state === 'rest' ? (
                        <Moon size={13} color={c.text3} strokeWidth={2} />
                      ) : null}
                    </View>
                  </View>
                );
              })}
            </View>
            {wg.isRestDayToday ? (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  marginBottom: 12,
                }}
              >
                <Moon size={16} color={c.text2} strokeWidth={2} />
                <Txt variant="callout" tone="secondary" style={{ flexShrink: 1 }}>
                  {t('ui.today.restDay')}
                </Txt>
              </View>
            ) : null}
            {featured ? (
              <Group>
                <Row
                  title={featured.name}
                  sub={`${t('ui.today.blocks', { count: featured.blocks.length })} · ${f.human(featured.cachedTotalDurationMs / 1000)}`}
                  onPress={() => router.push(`/workouts/${featured.id}`)}
                  right={
                    <Button
                      label={t('ui.today.start')}
                      size="sm"
                      icon={Play}
                      accessibilityLabel={t('ui.today.startA11y', {
                        name: featured.name,
                      })}
                      testID="today-start-featured-workout"
                      onPress={() => {
                        if (prepareWorkoutExecution(featured.id)) router.push('/workouts/player');
                      }}
                    />
                  }
                />
              </Group>
            ) : null}
          </View>
        </Section>

        <FocusTodayCard />

        <Section title={t('ui.today.recentTitle')}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginHorizontal: -18 }}
            contentContainerStyle={{ paddingHorizontal: 18, gap: 6 }}
          >
            {(recentQuickTimers.length
              ? recentQuickTimers
              : [
                  {
                    mode: 'TABATA',
                    title: 'Tabata',
                    prepSeconds: 10,
                    workSeconds: 20,
                    restSeconds: 10,
                    setsCount: 8,
                  } as QuickTimerParams,
                ]
            ).map((q, i) => {
              const r = recentLabel(q);
              return (
                <Pressable
                  key={i}
                  onPress={() => startQuick(q)}
                  accessibilityRole="button"
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    borderRadius: 999,
                    paddingVertical: 9,
                    paddingHorizontal: 13,
                    backgroundColor: c.sunken,
                    opacity: pressed ? 0.85 : 1,
                  })}
                >
                  <Zap size={15} color={c.text} strokeWidth={2} />
                  <Txt variant="callout" style={{ fontWeight: '600' }}>
                    {r.label}
                  </Txt>
                  {r.cfg ? (
                    <Txt variant="callout" tone="secondary" num>
                      {r.cfg}
                    </Txt>
                  ) : null}
                </Pressable>
              );
            })}
            <Pressable
              onPress={() => router.push('/workouts')}
              accessibilityRole="button"
              style={{
                borderRadius: 999,
                paddingVertical: 9,
                paddingHorizontal: 13,
                backgroundColor: c.sunken,
              }}
            >
              <Txt variant="callout" style={{ fontWeight: '500' }}>
                {t('ui.today.all')}
              </Txt>
            </Pressable>
          </ScrollView>
        </Section>
        <View style={{ height: 8 }} />
      </Screen>

      <CustomWaterSheet
        visible={sheet === 'custom'}
        onClose={() => setSheet(null)}
        onSubmit={(ml, bev, when) => {
          logger.logCustom(ml, bev, when);
          setSheet(null);
        }}
      />
      <BeverageSheet
        container={sheet && typeof sheet === 'object' ? sheet.bev : null}
        onClose={() => setSheet(null)}
        onPick={(ct, bev) => {
          logger.logContainer(ct, bev);
          setSheet(null);
        }}
        onEdit={() => {
          setSheet(null);
          router.push('/hydration/containers');
        }}
      />
      <RemindersSheet visible={sheet === 'reminders'} onClose={() => setSheet(null)} />
    </>
  );
}
