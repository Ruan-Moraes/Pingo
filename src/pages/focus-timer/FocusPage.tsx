import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useShallow } from 'zustand/react/shallow';
import { useFocusStore, type CompanionMood } from '@/app/store/useFocusStore';
import { useHydroTempoStore } from '@/app/store/useHydroTempoStore';
import { phaseDuration } from '@/features/run-focus-session/focusEngine';
import { isWaterDiscouragedAt } from '@/features/schedule-hydration-reminders';
import { toCycleConfig } from '@/app/store/useFocusStore';
import { font } from '@/shared/theme/scale';
import { useTheme } from '@/shared/theme/ThemeContext';
import { Brain, ChartColumn, ChevronDown, Droplet, Flame, Pause, Play, SkipForward, Sparkles } from '@/shared/ui/icons';
import {
  Button,
  Card,
  ConfirmSheet,
  Group,
  Header,
  IconButton,
  LinkButton,
  Pill,
  PressScale,
  Ring,
  Row,
  Screen,
  Section,
  Txt,
  useIsland,
} from '@/shared/ui/kit';
import { BreakWaterCard } from './BreakWaterCard';
import { companionFace, CompanionView, type CompanionFace } from './CompanionView';
import { TaskDot } from './TaskDot';
import { TaskPickerSheet } from './TaskPickerSheet';
import { clock, usePhaseLabel } from './useFocusText';

/**
 * The Focus tab. One big ring with the companion, one primary action. Everything else (task, today,
 * tasks) sits below and never competes with the timer.
 */
export function FocusPage() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const c = tokens.c;
  const island = useIsland();
  const phaseLabel = usePhaseLabel();
  const { width } = useWindowDimensions();
  const workoutRunning = useHydroTempoStore((s) => s.activePlan !== null);
  // Checked on each render (the focus clock re-renders every second), so it flips at the cutoff.
  const waterDiscouraged = useHydroTempoStore((s) => isWaterDiscouragedAt(new Date(), s.profile, s.settings));
  const {
    snapshot, settings, today, streak, tasks, selectedTaskId, companion, mood, lastReward,
    start, pause, resume, stopEarly, selectTask,
  } = useFocusStore(
    useShallow((s) => ({
      snapshot: s.snapshot,
      settings: s.settings,
      today: s.today,
      streak: s.streak,
      tasks: s.tasks,
      selectedTaskId: s.selectedTaskId,
      companion: s.companion,
      mood: s.mood,
      lastReward: s.lastReward,
      start: s.start,
      pause: s.pause,
      resume: s.resume,
      stopEarly: s.stopEarly,
      selectTask: s.selectTask,
    })),
  );
  const [pickerOpen, setPickerOpen] = useState(false);
  const [confirmStop, setConfirmStop] = useState(false);
  useEffect(() => {
    if (!lastReward || Date.now() - lastReward.at > 3000) return;
    island.show({ title: t('ui.focus.reward', { count: lastReward.coins }), tone: 'success', icon: Sparkles, compact: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastReward?.at]);

  const isFocus = snapshot.phase === 'FOCUS';
  const idle = snapshot.state === 'IDLE';
  const paused = snapshot.state === 'PAUSED';
  const color = isFocus ? c.focus : c.water;
  const task = tasks.find((x) => x.id === (idle ? selectedTaskId : snapshot.taskId)) ?? null;

  const baseMood: CompanionMood = idle
    ? isFocus
      ? 'idle'
      : 'drinking'
    : paused
      ? 'idle'
      : isFocus
        ? 'focused'
        : 'drinking';
  // Short reactions (set and cleared by the store) win over the mood that follows the timer. While a focus
  // session runs, the face evolves with its progress.
  const shownMood: CompanionFace =
    mood === 'happy' || mood === 'sad' ? mood : paused && !idle ? 'paused' : companionFace(baseMood, snapshot.progress);

  const ringSize = Math.min(width - 72, 300);
  const nextPhase = isFocus
    ? snapshot.completedInCycle + 1 >= snapshot.longBreakEvery
      ? 'LONG_BREAK'
      : 'SHORT_BREAK'
    : 'FOCUS';
  const nextMin = Math.round(phaseDuration(toCycleConfig(settings), nextPhase) / 60_000);

  const onStart = () => {
    if (workoutRunning) {
      island.show({ title: t('ui.focus.workoutRunning'), tone: 'neutral' });
      return;
    }
    start();
  };

  const status = idle
    ? isFocus
      ? t('ui.focus.state.ready')
      : t('ui.focus.state.readyBreak')
    : paused
      ? t('ui.focus.state.paused')
      : phaseLabel(snapshot.phase);

  return (
    <Screen testID="focus-screen">
      <Header
        title={t('ui.focus.title')}
        large
        right={<IconButton icon={ChartColumn} label={t('ui.focus.stats')} onPress={() => router.push('/focus/stats')} testID="focus-open-stats" />}
      />

      <View style={{ alignItems: 'center', marginTop: 8 }}>
        <Ring
          progress={idle ? 0 : snapshot.progress}
          glideMs={snapshot.state === 'RUNNING' ? 1000 : undefined}
          size={ringSize}
          stroke={12}
          color={color}
          track={c.sunken}
          accessibilityLabel={t('ui.focus.remainingA11y', { phase: phaseLabel(snapshot.phase), time: clock(snapshot.remainingMs) })}
        >
          <Pressable onPress={() => router.push('/focus/companion')} accessibilityRole="button" accessibilityLabel={t('ui.focus.companion.title')}>
            <CompanionView mood={shownMood} equipped={companion.equipped} size={ringSize * 0.36} />
          </Pressable>
          <Txt
            num
            style={{ fontSize: Math.min(font.clock * 0.6, ringSize * 0.2), fontWeight: '700', marginTop: 2 }}
            testID="focus-clock"
            accessibilityElementsHidden
          >
            {clock(snapshot.remainingMs)}
          </Txt>
          <Txt variant="footnoteStrong" style={{ color }}>{status}</Txt>
        </Ring>

        <CycleDots
          done={snapshot.completedInCycle}
          total={snapshot.longBreakEvery}
          current={isFocus && !idle ? snapshot.progress : null}
          color={c.focus}
          track={c.sunken}
        />
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            marginTop: 10,
            paddingVertical: 6,
            paddingLeft: 10,
            paddingRight: 12,
            borderRadius: 999,
            backgroundColor: c.sunken,
            maxWidth: '90%',
          }}
        >
          <Sparkles size={13} color={c.focus} strokeWidth={2.2} />
          <Txt variant="footnote" tone="secondary" style={{ fontWeight: '500', flexShrink: 1 }}>
            {t(`ui.focus.companion.mood.${shownMood}`)}
          </Txt>
        </View>
      </View>

      {isFocus ? (
        <PressScale
          onPress={() => setPickerOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={`${t('ui.focus.chooseTask')}: ${task?.title ?? t('ui.focus.noTask')}`}
          testID="focus-task-chip"
          style={{
            alignSelf: 'center',
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            marginTop: 14,
            paddingVertical: 8,
            paddingHorizontal: 14,
            borderRadius: 999,
            backgroundColor: c.surface,
            borderWidth: 1,
            borderColor: c.line,
            maxWidth: '90%',
          }}
        >
          {task ? <TaskDot task={task} /> : (
            <>
              <Brain size={16} color={c.text2} strokeWidth={2} />
              <Txt variant="callout">{t('ui.focus.noTask')}</Txt>
            </>
          )}
          {task ? (
            <Txt variant="caption" tone="secondary" num>
              {t('ui.focus.tasks.progress', { done: task.completedPomodoros, est: task.estimatedPomodoros })}
            </Txt>
          ) : null}
          <ChevronDown size={16} color={c.text3} strokeWidth={2} />
        </PressScale>
      ) : null}

      <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
        {idle ? (
          <>
            <Button
              label={isFocus ? t('ui.focus.start') : t('ui.focus.startBreak')}
              icon={Play}
              block
              color={color}
              style={{ flex: 1 }}
              onPress={onStart}
              testID="focus-start"
            />
            {!isFocus ? (
              <Button label={t('ui.focus.skipBreak')} icon={SkipForward} kind="neutral" onPress={stopEarly} testID="focus-skip" />
            ) : null}
          </>
        ) : (
          <>
            <Button
              label={paused ? t('ui.focus.resume') : t('ui.focus.pause')}
              icon={paused ? Play : Pause}
              kind={paused ? 'primary' : 'tonal'}
              color={color}
              block
              style={{ flex: 1 }}
              onPress={paused ? resume : pause}
              testID="focus-pause"
            />
            <Button
              label={isFocus ? t('ui.focus.stop') : t('ui.focus.skipBreak')}
              kind="neutral"
              icon={isFocus ? undefined : SkipForward}
              onPress={() => (isFocus ? setConfirmStop(true) : stopEarly())}
              testID="focus-stop"
            />
          </>
        )}
      </View>
      {idle || isFocus ? (
        <Txt variant="caption" tone="tertiary" style={{ textAlign: 'center', marginTop: 8 }}>
          {t('ui.focus.nextUp', { phase: phaseLabel(nextPhase).toLowerCase(), min: nextMin })}
        </Txt>
      ) : null}

      {!isFocus && settings.breakWaterPrompt && !waterDiscouraged ? (
        <View style={{ marginTop: 16 }}>
          <BreakWaterCard loggedMl={snapshot.waterMlDuring} />
        </View>
      ) : null}

      <Section title={t('ui.focus.today.title')}>
        <Card onPress={() => router.push('/focus/stats')} testID="focus-today-card">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <Ring progress={today.goal > 0 ? today.completed / today.goal : 0} size={52} stroke={6} color={c.focus} track={c.sunken}>
              <Txt variant="footnoteStrong" num>{today.completed}</Txt>
            </Ring>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt variant="calloutStrong">
                {today.completed >= today.goal ? t('ui.focus.today.goalMet') : t('ui.focus.today.value', { done: today.completed, goal: today.goal })}
              </Txt>
              <Txt variant="footnote" tone="secondary">
                {t('ui.focus.today.minutes', { min: Math.round(today.focusMs / 60_000) })}
              </Txt>
            </View>
            {streak.current > 0 ? (
              <Pill icon={Flame} label={t('ui.focus.streak', { count: streak.current })} bg={c.warningSoft} fg={c.warning} />
            ) : null}
          </View>
        </Card>
        <Pressable
          onPress={() => router.push('/focus/companion')}
          accessibilityRole="button"
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10, marginHorizontal: 4 }}
        >
          <Droplet size={14} color={c.water} strokeWidth={2} />
          <Txt variant="footnote" tone="secondary">{t('ui.focus.companion.coins', { count: companion.coins })}</Txt>
        </Pressable>
      </Section>

      <Section title={t('ui.focus.tasks.title')} action={<LinkButton label={t('ui.focus.tasks.seeAll')} onPress={() => router.push('/focus/tasks')} />}>
        {tasks.length === 0 ? (
          <Card onPress={() => router.push({ pathname: '/focus/tasks', params: { new: '1' } })}>
            <Txt variant="calloutStrong">{t('ui.focus.tasks.emptyTitle')}</Txt>
            <Txt variant="footnote" tone="secondary" oneLine={false} style={{ marginTop: 2 }}>
              {t('ui.focus.tasks.emptyBody')}
            </Txt>
          </Card>
        ) : (
          <Group>
            {tasks.slice(0, 3).map((x) => (
              <Row
                key={x.id}
                titleNode={<TaskDot task={x} />}
                value={t('ui.focus.tasks.progress', { done: x.completedPomodoros, est: x.estimatedPomodoros })}
                selected={x.id === selectedTaskId}
                accessibilityLabel={`${x.title}, ${t('ui.focus.tasks.progressA11y', { done: x.completedPomodoros, est: x.estimatedPomodoros })}`}
                onPress={() => selectTask(x.id === selectedTaskId ? null : x.id)}
              />
            ))}
          </Group>
        )}
      </Section>

      <TaskPickerSheet visible={pickerOpen} onClose={() => setPickerOpen(false)} />
      <ConfirmSheet
        visible={confirmStop}
        onClose={() => setConfirmStop(false)}
        icon={Pause}
        title={t('ui.focus.abandon.title')}
        body={t('ui.focus.abandon.body')}
        confirmLabel={t('ui.focus.abandon.confirm')}
        onConfirm={() => {
          setConfirmStop(false);
          stopEarly();
        }}
      />
    </Screen>
  );
}

/**
 * Focus sessions of the current cycle as capsules: done ones filled, the running one wider and filling up
 * with the session, the rest empty. The long break comes after the last one.
 */
function CycleDots({ done, total, current, color, track }: { done: number; total: number; current: number | null; color: string; track: string }) {
  const { t } = useTranslation();
  return (
    <View
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 16 }}
      accessible
      accessibilityLabel={t('ui.focus.cycleA11y', { done: Math.min(done, total), total })}
    >
      {Array.from({ length: total }, (_, i) => {
        const running = current != null && i === done;
        return <CycleCapsule key={i} filled={i < done} running={running} progress={running ? current : 0} color={color} track={track} />;
      })}
    </View>
  );
}

/**
 * One capsule of the cycle. Grows smoothly when its session starts (instead of jumping and pushing its
 * neighbours) and fills on the UI thread with a scale from the left, gliding between the once-a-second ticks.
 */
function CycleCapsule({ filled, running, progress, color, track }: { filled: boolean; running: boolean; progress: number; color: string; track: string }) {
  const reduce = useReducedMotion();
  const width = useSharedValue(running ? 36 : 20);
  const fill = useSharedValue(running ? progress : 0);
  const target = Math.min(1, Math.max(0, progress));
  useEffect(() => {
    const w = running ? 36 : 20;
    width.value = reduce ? w : withTiming(w, { duration: 320, easing: Easing.out(Easing.cubic) });
  }, [running, reduce, width]);
  useEffect(() => {
    const next = running ? target : 0;
    if (reduce) fill.value = next;
    else if (next >= fill.value) fill.value = withTiming(next, { duration: 1000, easing: Easing.linear });
    else fill.value = withTiming(next, { duration: 250, easing: Easing.out(Easing.cubic) });
  }, [running, target, reduce, fill]);
  const box = useAnimatedStyle(() => ({ width: width.value }));
  const bar = useAnimatedStyle(() => ({ transform: [{ scaleX: fill.value }] }));
  return (
    <Animated.View style={[{ height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: filled ? color : track }, box]}>
      {running ? (
        <Animated.View style={[{ width: '100%', height: '100%', backgroundColor: color, borderRadius: 4, transformOrigin: 'left' }, bar]} />
      ) : null}
    </Animated.View>
  );
}
