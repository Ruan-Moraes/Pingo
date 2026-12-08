import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useRouter } from 'expo-router';
import { ChevronRight, Droplet, Flame, Hourglass, Lock, Pause, Play, RotateCcw, SkipBack, SkipForward, Unlock, X, type LucideIcon } from '@/shared/ui/icons';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, Pressable, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, interpolateColor, runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, Easing } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useHydroTempoStore } from '@/app/store/useHydroTempoStore';
import { useShallow } from 'zustand/react/shallow';
import type { TimerPhase } from '@/entities/workout';
import { WorkoutTimerEngine, type EngineTransitionEvent, type TimerSnapshot } from '@/features/run-workout-session/timerEngine';
import {
  clearWorkoutBackgroundNotifications,
  endWorkoutLiveStatus,
  scheduleWorkoutCompletionSafetyNotification,
  updateWorkoutLiveStatus,
} from '@/features/workout-live-status';
import { audioEngine } from '@/shared/audio/audioEngine';
import { i18n } from '@/shared/i18n';
import { KV_KEYS, kvStore } from '@/shared/lib/kvStore';
import { setWorkoutForeground } from '@/shared/notifications';
import { formatDurationClock } from '@/shared/lib/units';
import { useFormat } from '@/shared/lib/useFormat';
import { useTheme } from '@/shared/theme/ThemeContext';
import { phaseInk } from '@/shared/theme/tokens';
import { Bar, Button, IslandHost, Sheet, SheetHost, Tile, Txt, useIsland } from '@/shared/ui/kit';

const PHASE_ICON: Record<TimerPhase, LucideIcon> = {
  PREP: Hourglass,
  WORK: Flame,
  REST: Droplet,
  TRANSITION: ChevronRight,
  DONE: Flame,
} as Record<TimerPhase, LucideIcon>;

/**
 * Workout player (`SCR-06`), design system v2: phase-colored full screen, big tabular clock, set dots,
 * thumb-zone controls, hold-to-unlock (1.5 s), landscape layout and a "Treino pausado" sheet.
 * Timer engine, audio/voice cues, checkpoints and background handling are unchanged.
 */

export function WorkoutPlayerPage() {
  const { t } = useTranslation();
  const router = useRouter();
  const { activePlan, resumingCheckpoint, todayLogicalDate, settings, containers, quickLogContainer, finalizeWorkoutSession } = useHydroTempoStore(
    useShallow((s) => ({
      activePlan: s.activePlan,
      resumingCheckpoint: s.resumingCheckpoint,
      todayLogicalDate: s.todayLogicalDate,
      settings: s.settings,
      containers: s.containers,
      quickLogContainer: s.quickLogContainer,
      finalizeWorkoutSession: s.finalizeWorkoutSession,
    })),
  );

  const engineRef = useRef<WorkoutTimerEngine>(new WorkoutTimerEngine());
  const finishingRef = useRef(false);
  const [snapshot, setSnapshot] = useState<TimerSnapshot | null>(null);
  const renderKeyRef = useRef('');
  const [touchLocked, setTouchLocked] = useState(false);
  const [endConfirmOpen, setEndConfirmOpen] = useState(false);
  const [discardArmed, setDiscardArmed] = useState(false);
  const island = useIsland();
  const f = useFormat();
  const { width, height } = useWindowDimensions();
  const landscape = width > height;
  const insets = useSafeAreaInsets();

  const workoutBottle = useMemo(() => containers.find((c) => c.isWorkoutDefault) ?? containers[0] ?? null, [containers]);

  const handleEngineEvents = useCallback((events: EngineTransitionEvent[]) => {
    if (events.length === 0) return;
    const curSettings = useHydroTempoStore.getState().settings;
    const locale = useHydroTempoStore.getState().effectiveLocale;

    for (const ev of events) {
      if (ev.type === 'STEP_ENTERED') {
        const cfg = ev.step.effectiveConfig;
        const phase = ev.step.phase;
        const cue =
          phase === 'WORK' ? audioEngine.getWorkStartCueForPack(cfg.soundPackId) : phase === 'REST' ? 'rest' : phase === 'TRANSITION' ? 'transition' : 'beep';

        if (cue && cfg.soundPackId !== 'mute') {
          void audioEngine.playCue(cue, {
            volume: curSettings.alertVolume,
            musicMode: curSettings.musicCoexistenceMode,
            vibrationEnabled: cfg.vibrationEnabled,
            hapticStyle: phase === 'WORK' ? 'medium' : 'light',
          });
        }

        if (cfg.ttsEnabled && curSettings.ttsEventsMask[phase === 'PREP' ? 'prep' : phase === 'WORK' ? 'work' : phase === 'REST' ? 'rest' : 'transition']) {
          let spoken = '';
          const stepDurSec = Math.round((ev.step.baseDurationMs + ev.step.adjustedDeltaMs) / 1000);
          if (phase === 'PREP') {
            spoken = i18n.t('workouts.player.voiceCues.prep', {
              name: ev.step.title,
            });
          } else if (phase === 'WORK') {
            spoken =
              stepDurSec <= 15
                ? i18n.t('workouts.player.voiceCues.workShort')
                : i18n.t('workouts.player.voiceCues.work', {
                    name: ev.step.title,
                  });
          } else if (phase === 'REST') {
            spoken = i18n.t('workouts.player.voiceCues.rest', {
              next: ev.nextStep?.title ?? '',
            });
          } else {
            spoken = i18n.t('workouts.player.voiceCues.transition', {
              next: ev.step.title,
            });
          }

          if (spoken) {
            void audioEngine.speakInstruction(spoken, {
              language: curSettings.ttsLanguageOverride ?? locale,
              voiceIdentifier: curSettings.ttsVoiceIdentifier,
              rate: curSettings.ttsSpeechRate,
              volume: curSettings.alertVolume,
              musicMode: curSettings.musicCoexistenceMode,
              fallbackCue: cue,
            });
          }
        }
      } else if (ev.type === 'SECOND_WARNING') {
        if (ev.step.effectiveConfig.ttsEnabled && curSettings.ttsEventsMask.warnings) {
          void audioEngine.speakInstruction(
            i18n.t('workouts.player.voiceCues.remainingSec', {
              seconds: ev.secondsRemaining,
            }),
            {
              language: curSettings.ttsLanguageOverride ?? locale,
              voiceIdentifier: curSettings.ttsVoiceIdentifier,
              rate: curSettings.ttsSpeechRate,
              volume: curSettings.alertVolume,
              musicMode: curSettings.musicCoexistenceMode,
              fallbackCue: 'beep',
            },
          );
        }
      } else if (ev.type === 'HALFWAY_REACHED') {
        if (ev.step.effectiveConfig.ttsEnabled && curSettings.ttsEventsMask.warnings) {
          void audioEngine.speakInstruction(i18n.t('workouts.player.voiceCues.halfway'), {
            language: curSettings.ttsLanguageOverride ?? locale,
            voiceIdentifier: curSettings.ttsVoiceIdentifier,
            rate: curSettings.ttsSpeechRate,
            volume: curSettings.alertVolume,
            musicMode: curSettings.musicCoexistenceMode,
          });
        }
      } else if (ev.type === 'COUNTDOWN_TICK') {
        if (ev.step.effectiveConfig.ttsEnabled && curSettings.ttsCountdownSpoken) {
          void audioEngine.speakInstruction(String(ev.secondsRemaining), {
            language: curSettings.ttsLanguageOverride ?? locale,
            voiceIdentifier: curSettings.ttsVoiceIdentifier,
            rate: curSettings.ttsSpeechRate,
            volume: curSettings.alertVolume,
            musicMode: curSettings.musicCoexistenceMode,
            fallbackCue: 'beep',
          });
        } else if (ev.step.effectiveConfig.soundPackId !== 'mute') {
          void audioEngine.playCue('beep', {
            volume: curSettings.alertVolume * 0.8,
            musicMode: curSettings.musicCoexistenceMode,
            vibrationEnabled: false,
          });
        }
      } else if (ev.type === 'SESSION_COMPLETED') {
        void audioEngine.playCue('complete', {
          volume: curSettings.alertVolume,
          musicMode: curSettings.musicCoexistenceMode,
          vibrationEnabled: curSettings.vibrationEnabled,
          hapticStyle: 'success',
        });
        if (curSettings.ttsEnabled && curSettings.ttsEventsMask.complete) {
          void audioEngine.speakInstruction(i18n.t('workouts.player.voiceCues.completed'), {
            language: curSettings.ttsLanguageOverride ?? locale,
            voiceIdentifier: curSettings.ttsVoiceIdentifier,
            rate: curSettings.ttsSpeechRate,
            volume: curSettings.alertVolume,
            musicMode: curSettings.musicCoexistenceMode,
          });
        }
      }
    }
  }, []);

  // Initialize Engine on Mount
  useEffect(() => {
    if (!activePlan) {
      // Finishing clears activePlan; don't override the navigation to the summary.
      if (!finishingRef.current) router.replace('/(tabs)/workouts');
      return;
    }

    // Before the first event fires: players created on first use made the opening cue late.
    // Blocks can override the sound pack, so every short cue is warmed (a few small WAVs).
    audioEngine.preload(['beep', 'whistle', 'bell', 'soft', 'rest', 'transition', 'complete', 'droplet']);
    const engine = engineRef.current;
    if (resumingCheckpoint) {
      // Cues for time that already passed are not replayed; the snapshot shows where the workout is.
      engine.restoreFromCheckpoint(resumingCheckpoint, true);
      setSnapshot(engine.getSnapshot());
    } else {
      const initialEvents = engine.start(activePlan, todayLogicalDate);
      setSnapshot(engine.getSnapshot());
      handleEngineEvents(initialEvents);
    }

    if (settings.keepAwakeEnabled) {
      void activateKeepAwakeAsync('hydrotempo-workout').catch(() => undefined);
    }
    if (settings.soundPackId !== 'mute' || settings.ttsEnabled) {
      void audioEngine.startBackgroundWorkoutSession(settings.musicCoexistenceMode);
    }

    return () => {
      deactivateKeepAwake('hydrotempo-workout');
      void audioEngine.stopBackgroundWorkoutSession(settings.musicCoexistenceMode);
      audioEngine.releaseWorkoutPlayers();
    };
    // Runs once per plan on purpose: re-running on settings/router changes would restart the engine.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePlan]);

  // High-Precision 100ms Monotonic Tick Loop + Checkpoint Persistence
  useEffect(() => {
    let tickCounter = 0;
    const interval = setInterval(() => {
      const engine = engineRef.current;
      const curSettings = useHydroTempoStore.getState().settings;
      const events = engine.tick(curSettings.ttsWarnMarksSec);
      const snap = engine.getSnapshot();
      // The engine ticks at 100 ms for precision, but the screen only shows whole seconds: re-render only when
      // something visible changes (≈1×/s instead of 10×/s). The progress bar interpolates on the UI thread.
      const key = snap
        ? `${snap.state}|${snap.currentStepIndex}|${Math.ceil(snap.stepRemainingMs / 1000)}|${Math.floor(snap.stepElapsedMs / 1000)}|${Math.ceil(snap.totalRemainingMs / 1000)}|${snap.completedWorkSetsCount}|${snap.waterConsumedDuringSessionMl}`
        : 'none';
      if (key !== renderKeyRef.current || events.length > 0) {
        renderKeyRef.current = key;
        setSnapshot(snap);
      }

      if (events.length > 0) {
        handleEngineEvents(events);
      }

      tickCounter += 1;
      // Synchronous checkpoint every 5 s, and immediately on any engine event (phase/step change, pause…)
      if (snap && snap.state !== 'COMPLETED' && (events.length > 0 || tickCounter % 50 === 0)) {
        const cp = engine.serializeCheckpoint();
        if (cp) {
          kvStore.setJson(KV_KEYS.ACTIVE_WORKOUT_CHECKPOINT, cp);
        }
      }

      if (events.some((e) => e.type === 'SESSION_COMPLETED') && snap) {
        finishingRef.current = true;
        const { session, suggestedBonusMl } = finalizeWorkoutSession({
          sessionId: snap.sessionId,
          plan: snap.plan,
          logicalDate: snap.logicalDate,
          startedAtIso: snap.startedAtIso,
          effectiveActiveMs: snap.effectiveActiveMs,
          totalPausedMs: snap.totalPausedMs,
          completedBlocks: snap.plan.totalBlocks,
          completedSets: snap.plan.totalWorkSets,
          status: 'COMPLETED',
        });
        router.replace(`/workouts/summary/${session.id}?bonus=${suggestedBonusMl}&water=${snap.waterConsumedDuringSessionMl}`);
      }
    }, 100);

    return () => clearInterval(interval);
  }, [finalizeWorkoutSession, handleEngineEvents, router]);

  // Lock-screen surface (sticky notification on Android, Live Activity on iOS), refreshed only when
  // the step, the run state or the step length changes (`RF-TRN-017`).
  const liveKey = snapshot
    ? `${snapshot.state}|${snapshot.currentStepIndex}|${snapshot.currentStep.adjustedDeltaMs}`
    : null;
  useEffect(() => {
    const snap = engineRef.current.getSnapshot();
    if (!snap || snap.state === 'COMPLETED') return;
    updateWorkoutLiveStatus(snap);
    const mode = useHydroTempoStore.getState().settings.workoutHydrationMode;
    setWorkoutForeground(snap.state === 'PAUSED' ? null : snap.currentStep.phase, mode === 'SUPPRESS_WORK');
  }, [liveKey]);

  useEffect(
    () => () => {
      setWorkoutForeground(null);
      endWorkoutLiveStatus();
    },
    [],
  );

  // AppState Background / Lock-Screen Reconciliation + Safety Notification (`RF-TRN-010`, `RF-TRN-017`)
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      const engine = engineRef.current;
      const snap = engine.getSnapshot();
      if (!snap) return;

      if (nextState === 'background' || nextState === 'inactive') {
        const cp = engine.serializeCheckpoint();
        if (cp) kvStore.setJson(KV_KEYS.ACTIVE_WORKOUT_CHECKPOINT, cp);
        if (snap.state === 'RUNNING' && !snap.plan.isStopwatch) {
          void scheduleWorkoutCompletionSafetyNotification(snap.plan.workoutName, snap.totalRemainingMs);
        }
      } else if (nextState === 'active') {
        void clearWorkoutBackgroundNotifications();
        const events = engine.tick(useHydroTempoStore.getState().settings.ttsWarnMarksSec);
        const reconciled = engine.getSnapshot();
        setSnapshot(reconciled);
        if (events.length > 0) {
          handleEngineEvents(events);
        }
      }
    });
    return () => sub.remove();
  }, [handleEngineEvents]);

  if (!snapshot) {
    return <View style={{ flex: 1, backgroundColor: '#090D16' }} />;
  }

  const cfg = snapshot.currentStep.effectiveConfig;
  const chosenPhaseHex =
    snapshot.state === 'COMPLETED'
      ? cfg.doneColorHex
      : snapshot.currentStep.phase === 'PREP'
        ? cfg.prepColorHex
        : snapshot.currentStep.phase === 'WORK'
          ? cfg.workColorHex
          : snapshot.currentStep.phase === 'REST'
            ? cfg.restColorHex
            : cfg.transitionColorHex;

  // Text, secondary text and pill colors are computed from the phase color (WCAG ≥ 4.5:1 for all of
  // them), instead of fixed opacities that dropped secondary text and pills below AA on mid-tone colors.
  const ink = phaseInk(chosenPhaseHex);
  const phaseBgHex = ink.bg;
  const fgColor = ink.fg;
  const mutedColor = ink.muted;
  const surfaceTranslucent = ink.tint;

  const showQuickWaterPill =
    workoutBottle && (snapshot.currentStep.phase === 'REST' || snapshot.currentStep.phase === 'TRANSITION' || snapshot.state === 'PAUSED');

  const handleEndSessionChoice = (savePartial: boolean) => {
    setEndConfirmOpen(false);
    if (savePartial && snapshot.effectiveActiveMs >= 5_000) {
      finishingRef.current = true;
      const { session, suggestedBonusMl } = finalizeWorkoutSession({
        sessionId: snapshot.sessionId,
        plan: snapshot.plan,
        logicalDate: snapshot.logicalDate,
        startedAtIso: snapshot.startedAtIso,
        effectiveActiveMs: snapshot.effectiveActiveMs,
        totalPausedMs: snapshot.totalPausedMs,
        completedBlocks: snapshot.completedBlocksCount,
        completedSets: snapshot.completedWorkSetsCount,
        status: 'PARTIAL',
      });
      router.replace(`/workouts/summary/${session.id}?bonus=${suggestedBonusMl}&water=${snapshot.waterConsumedDuringSessionMl}`);
    } else {
      finishingRef.current = true;
      useHydroTempoStore.getState().discardActiveWorkout();
      router.replace('/(tabs)/workouts');
    }
  };

  const isStopwatch = snapshot.plan.isStopwatch;
  const step = snapshot.currentStep;
  const paused = snapshot.state === 'PAUSED';
  const soft = surfaceTranslucent;
  const PhaseIcon = PHASE_ICON[step.phase] ?? Flame;
  const phaseLabel = paused ? t('ui.player.paused') : t(`workouts.player.phases.${step.phase}`).toUpperCase();
  const clock = formatDurationClock(snapshot.stepRemainingMs, !(isStopwatch && step.phase === 'WORK'));
  const remainingLabel = isStopwatch
    ? t('workouts.player.elapsedStopwatch')
    : t('ui.player.remaining', {
        time: formatDurationClock(snapshot.totalRemainingMs, true),
      });
  const nextLabel = snapshot.nextStep
    ? t('ui.player.next', {
        title: snapshot.nextStep.title,
        time: formatDurationClock(snapshot.nextStep.baseDurationMs + snapshot.nextStep.adjustedDeltaMs),
      })
    : t('ui.player.last');
  const workSteps = snapshot.plan.steps.filter((s) => s.blockIndex === step.blockIndex && s.cycleIndex === step.cycleIndex && s.phase === 'WORK');

  const refresh = (evs?: EngineTransitionEvent[]) => {
    setSnapshot(engineRef.current.getSnapshot());
    if (evs?.length) handleEngineEvents(evs);
  };
  const adjust = (deltaMs: number) => refresh(engineRef.current.adjustCurrentStepDuration(deltaMs));
  const logWater = () => {
    if (!workoutBottle) return;
    quickLogContainer(workoutBottle, snapshot.sessionId);
    engineRef.current.addSessionWaterMl(workoutBottle.capacityMl);
    setSnapshot(engineRef.current.getSnapshot());
    island.show({
      title: t('ui.player.waterAdded', {
        volume: f.vol(workoutBottle.capacityMl),
      }),
      tone: 'water',
      compact: true,
    });
  };
  const skipNext = () => {
    const evs = engineRef.current.skipNext();
    const snap = engineRef.current.getSnapshot();
    setSnapshot(snap);
    handleEngineEvents(evs);
    if (evs.some((e) => e.type === 'SESSION_COMPLETED') && snap) {
      finishingRef.current = true;
      const { session, suggestedBonusMl } = finalizeWorkoutSession({
        sessionId: snap.sessionId,
        plan: snap.plan,
        logicalDate: snap.logicalDate,
        startedAtIso: snap.startedAtIso,
        effectiveActiveMs: snap.effectiveActiveMs,
        totalPausedMs: snap.totalPausedMs,
        completedBlocks: snap.plan.totalBlocks,
        completedSets: snap.plan.totalWorkSets,
        status: 'COMPLETED',
      });
      router.replace(`/workouts/summary/${session.id}?bonus=${suggestedBonusMl}&water=${snap.waterConsumedDuringSessionMl}`);
    }
  };
  const togglePause = () => {
    if (snapshot.state === 'RUNNING') engineRef.current.pause();
    else engineRef.current.resume();
    setSnapshot(engineRef.current.getSnapshot());
  };
  const openEnd = () => {
    engineRef.current.pause();
    setSnapshot(engineRef.current.getSnapshot());
    setDiscardArmed(false);
    setEndConfirmOpen(true);
  };

  const pc = { fg: fgColor, bg: phaseBgHex, soft };

  const topBar = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      {/* Hidden + disabled while locked. Toggling pointerEvents here made Android drop the first tap after unlocking. */}
      <View style={{ opacity: touchLocked ? 0 : 1 }}>
        <Pressable
          onPress={openEnd}
          disabled={touchLocked}
          accessibilityElementsHidden={touchLocked}
          importantForAccessibility={touchLocked ? 'no-hide-descendants' : 'auto'}
          accessibilityRole="button"
          accessibilityLabel={t('ui.player.end')}
          testID="player-stop-btn"
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            backgroundColor: soft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <X size={22} color={fgColor} strokeWidth={2} />
        </Pressable>
      </View>
      <View style={{ flex: 1, minWidth: 0, alignItems: 'center' }}>
        <Txt variant="calloutStrong" style={{ color: fgColor, fontWeight: '700' }}>
          {snapshot.plan.workoutName}
        </Txt>
        <Txt variant="footnote" num style={{ color: mutedColor }}>
          {remainingLabel}
        </Txt>
      </View>
      <LockButton locked={touchLocked} fg={fgColor} bg={phaseBgHex} soft={soft} onLock={() => setTouchLocked(true)} onUnlock={() => setTouchLocked(false)} />
    </View>
  );

  const setRow =
    step.setCount > 1 ? (
      <>
        <Txt
          num
          style={{
            color: fgColor,
            fontSize: landscape ? 20 : 24,
            fontWeight: '700',
            marginTop: 2,
          }}
        >
          {t('ui.player.set', { n: step.setIndex + 1 })}{' '}
          <Txt
            num
            style={{
              color: mutedColor,
              fontSize: landscape ? 20 : 24,
              fontWeight: '700',
            }}
          >
            {t('ui.player.ofSets', { total: step.setCount })}
          </Txt>
        </Txt>
        {!landscape ? (
          <View
            style={{
              flexDirection: 'row',
              gap: 4,
              marginTop: 10,
              marginBottom: 4,
            }}
          >
            {workSteps.map((s, k) => {
              const done = k < step.setIndex || (k === step.setIndex && step.phase !== 'WORK');
              const cur = k === step.setIndex && step.phase === 'WORK';
              return (
                <View
                  key={s.index}
                  style={{
                    width: Math.max(10, Math.min(28, 220 / workSteps.length)),
                    height: 6,
                    borderRadius: 3,
                    backgroundColor: done ? fgColor : cur ? mutedColor : soft,
                  }}
                />
              );
            })}
          </View>
        ) : null}
      </>
    ) : null;

  const controls = touchLocked ? (
    <View
      style={{
        marginHorizontal: 18,
        marginBottom: 16,
        padding: 16,
        borderRadius: 16,
        backgroundColor: soft,
        alignItems: 'center',
      }}
    >
      <Txt variant="headline" style={{ color: fgColor }}>
        {t('ui.player.locked')}
      </Txt>
      <Txt
        variant="callout"
        oneLine={false}
        style={{
          color: mutedColor,
          textAlign: 'center',
          fontWeight: '500',
        }}
      >
        {t('ui.player.lockedHint')}
      </Txt>
    </View>
  ) : (
    <View>
      {snapshot.state === 'WAITING_BLOCK_CONFIRM' ? (
        <View
          style={{
            marginHorizontal: 18,
            marginBottom: 14,
            padding: 14,
            borderRadius: 16,
            backgroundColor: soft,
            gap: 10,
            alignItems: 'center',
          }}
        >
          <Txt variant="callout" oneLine={false} style={{ color: fgColor, textAlign: 'center', fontWeight: '600' }}>
            {t('workouts.player.waitingBlockConfirm')}
          </Txt>
          <PlayerPill
            colors={pc}
            label={t('workouts.player.startNextBlock')}
            onPress={() => refresh(engineRef.current.confirmNextBlock())}
            a11y={t('workouts.player.startNextBlock')}
            solid
            icon={Play}
          />
        </View>
      ) : null}
      <View
        style={{
          flexDirection: 'row',
          gap: 8,
          justifyContent: 'center',
          marginBottom: 18,
          flexWrap: 'wrap',
          paddingHorizontal: 12,
        }}
      >
        {!isStopwatch ? (
          <>
            <PlayerPill colors={pc} label="−10s" onPress={() => adjust(-10_000)} a11y={t('ui.player.minus10')} testID="player-adjust--10s" />
            <PlayerPill
              colors={pc}
              label="+10s"
              onPress={() => adjust(10_000)}
              onLongPress={() => adjust(30_000)}
              a11y={t('ui.player.plus10')}
              testID="player-adjust-+10s"
            />
          </>
        ) : null}
        <PlayerPill colors={pc} label="" onPress={() => refresh(engineRef.current.restartStep())} a11y={t('workouts.player.restartStep')} icon={RotateCcw} />
        {showQuickWaterPill && workoutBottle ? (
          <PlayerPill
            colors={pc}
            label={`+${f.vol(workoutBottle.capacityMl)}`}
            onPress={logWater}
            a11y={t('ui.player.waterA11y', {
              volume: f.vol(workoutBottle.capacityMl),
            })}
            icon={Droplet}
            solid
            testID="intra-workout-water-btn"
          />
        ) : null}
      </View>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 28,
          marginBottom: landscape ? 4 : 26,
        }}
      >
        <RoundBtn
          colors={pc}
          size={64}
          icon={SkipBack}
          onPress={() => refresh(engineRef.current.skipPrevious())}
          a11y={t('ui.player.prev')}
          testID="player-prev-btn"
        />
        <RoundBtn
          colors={pc}
          size={92}
          icon={snapshot.state === 'RUNNING' ? Pause : Play}
          onPress={togglePause}
          a11y={snapshot.state === 'RUNNING' ? t('workouts.player.pause') : t('workouts.player.resume')}
          testID="player-play-pause-btn"
          solid
          iconSize={38}
        />
        <RoundBtn colors={pc} size={64} icon={SkipForward} onPress={skipNext} a11y={t('ui.player.nextStep')} testID="player-next-btn" />
      </View>
    </View>
  );

  const center = (
    <View style={{ alignItems: 'center', paddingHorizontal: 18 }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          paddingVertical: 6,
          paddingHorizontal: 12,
          borderRadius: 999,
          backgroundColor: soft,
        }}
      >
        <PhaseIcon size={16} color={fgColor} strokeWidth={2.2} />
        <Txt
          style={{
            color: fgColor,
            fontSize: landscape ? 13 : 15,
            fontWeight: '800',
            letterSpacing: 1.2,
          }}
        >
          {phaseLabel}
        </Txt>
      </View>
      <Txt
        style={{
          color: fgColor,
          fontSize: landscape ? 20 : 24,
          fontWeight: '700',
          marginTop: landscape ? 8 : 14,
          maxWidth: '100%',
        }}
      >
        {step.title}
      </Txt>
      <Txt
        testID="player-main-clock"
        num
        adjustsFontSizeToFit
        accessibilityLiveRegion="polite"
        style={{
          color: fgColor,
          fontSize: landscape ? 132 : 112,
          fontWeight: '800',
          letterSpacing: landscape ? -5 : -4.5,
          lineHeight: landscape ? 136 : 118,
          marginTop: landscape ? 0 : 6,
          marginBottom: 2,
        }}
      >
        {clock}
      </Txt>
      {setRow}
      {!landscape && (step.blockCount > 1 || step.cycleCount > 1) ? (
        <Txt variant="callout" num style={{ color: mutedColor, marginTop: 4 }}>
          {[
            step.blockCount > 1
              ? t('workouts.player.blockProgress', {
                  current: step.blockIndex + 1,
                  total: step.blockCount,
                })
              : null,
            step.cycleCount > 1
              ? t('workouts.player.cycleProgress', {
                  current: step.cycleIndex + 1,
                  total: step.cycleCount,
                })
              : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </Txt>
      ) : null}
      {!landscape ? (
        <Txt variant="body" style={{ color: mutedColor, marginTop: 14 }}>
          {nextLabel}
        </Txt>
      ) : null}
      {!landscape && snapshot.waterConsumedDuringSessionMl > 0 ? (
        <Txt variant="callout" style={{ color: mutedColor, marginTop: 6 }}>
          {t('ui.player.waterSession', {
            volume: f.vol(snapshot.waterConsumedDuringSessionMl),
          })}
        </Txt>
      ) : null}
    </View>
  );

  return (
    <PhaseBackground
      color={phaseBgHex}
      testID="workout-player-screen"
      style={{
        flex: 1,
        paddingTop: insets.top,
        paddingBottom: insets.bottom,
        paddingLeft: insets.left,
        paddingRight: insets.right,
      }}
    >
      {landscape ? (
        <View style={{ flex: 1, flexDirection: 'row' }}>
          <View style={{ flex: 1.3, justifyContent: 'center', minWidth: 0 }}>{center}</View>
          <View
            style={{
              flex: 1,
              justifyContent: 'space-between',
              paddingVertical: 14,
              paddingRight: 18,
              minWidth: 0,
            }}
          >
            {topBar}
            <Txt variant="callout" style={{ color: mutedColor, textAlign: 'center' }}>
              {nextLabel}
            </Txt>
            <View style={{ transform: [{ scale: 0.88 }] }}>{controls}</View>
          </View>
        </View>
      ) : (
        <>
          <View style={{ paddingHorizontal: 14, paddingTop: 4 }}>{topBar}</View>
          <View style={{ marginTop: 10, marginHorizontal: 18 }}>
            <Bar progress={snapshot.totalProgress} color={fgColor} track={soft} smoothMs={snapshot.state === 'RUNNING' ? 1000 : 0} />
          </View>
          <View style={{ flex: 1, justifyContent: 'center' }}>{center}</View>
          {controls}
        </>
      )}

      <PauseSheet
        visible={endConfirmOpen}
        snapshot={snapshot}
        discardArmed={discardArmed}
        onResume={() => {
          setEndConfirmOpen(false);
          engineRef.current.resume();
          setSnapshot(engineRef.current.getSnapshot());
        }}
        onSave={() => handleEndSessionChoice(true)}
        onDiscard={() => {
          if (!discardArmed) {
            setDiscardArmed(true);
            setTimeout(() => setDiscardArmed(false), 3000);
            return;
          }
          handleEndSessionChoice(false);
          island.show({
            title: t('ui.player.discarded'),
            tone: 'neutral',
            icon: X,
          });
        }}
      />
      <SheetHost />
      <IslandHost />
    </PhaseBackground>
  );
}

type PC = { fg: string; bg: string; soft: string };

function PlayerPill({
  colors,
  label,
  onPress,
  onLongPress,
  a11y,
  testID,
  icon: Icon,
  solid,
}: {
  colors: PC;
  label: string;
  onPress: () => void;
  onLongPress?: () => void;
  a11y: string;
  testID?: string;
  icon?: LucideIcon;
  solid?: boolean;
}) {
  const fg = solid ? colors.bg : colors.fg;
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      testID={testID}
      style={({ pressed }) => ({
        height: 44,
        paddingHorizontal: 14,
        borderRadius: 999,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: solid ? colors.fg : colors.soft,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      {Icon ? <Icon size={17} color={fg} strokeWidth={2} /> : null}
      {label ? (
        <Txt variant="calloutStrong" num style={{ color: fg, fontWeight: '700' }}>
          {label}
        </Txt>
      ) : null}
    </Pressable>
  );
}

function RoundBtn({
  colors,
  size,
  icon: Icon,
  onPress,
  a11y,
  testID,
  solid,
  iconSize = 26,
}: {
  colors: PC;
  size: number;
  icon: LucideIcon;
  onPress: () => void;
  a11y: string;
  testID: string;
  solid?: boolean;
  iconSize?: number;
}) {
  const fg = solid ? colors.bg : colors.fg;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      testID={testID}
      style={({ pressed }) => ({
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: solid ? colors.fg : colors.soft,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <Icon size={iconSize} color={fg} fill={fg} strokeWidth={2} />
    </Pressable>
  );
}

/**
 * Lock: tap to lock; hold 1.5 s to unlock, with a ring filling around the button.
 * Built on native gestures: with Pressable, the hold left the JS responder stuck on Android,
 * so the next tap anywhere (e.g. the X) was swallowed, and the release counted as a "lock" tap.
 */
function LockButton({
  locked,
  fg,
  bg,
  soft,
  onLock,
  onUnlock,
}: {
  locked: boolean;
  fg: string;
  bg: string;
  soft: string;
  onLock: () => void;
  onUnlock: () => void;
}) {
  const { t } = useTranslation();
  const p = useSharedValue(0);
  const ring = useAnimatedStyle(() => ({
    opacity: p.value > 0 ? 1 : 0,
    transform: [{ scale: 1 + p.value * 0.12 }],
    borderWidth: 3 * p.value + 0.01,
  }));
  const hold = Gesture.LongPress()
    .enabled(locked)
    .minDuration(1500)
    .maxDistance(40)
    .onBegin(() => {
      p.value = withTiming(1, { duration: 1500, easing: Easing.linear });
    })
    .onStart(() => {
      runOnJS(onUnlock)();
    })
    .onFinalize(() => {
      cancelAnimation(p);
      p.value = withTiming(0, { duration: 120 });
    });
  const tap = Gesture.Tap()
    .enabled(!locked)
    .onEnd((_e, success) => {
      if (success) runOnJS(onLock)();
    });
  return (
    <GestureDetector gesture={Gesture.Race(hold, tap)}>
      <View
        accessible
        accessibilityRole="button"
        accessibilityLabel={locked ? t('ui.player.unlockA11y') : t('ui.player.lockA11y')}
        accessibilityActions={[{ name: 'activate' }]}
        onAccessibilityAction={() => (locked ? onUnlock() : onLock())}
        testID="player-touch-lock-btn"
        hitSlop={8}
        style={{
          width: 44,
          height: 44,
          borderRadius: 22,
          backgroundColor: locked ? fg : soft,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              top: -4,
              left: -4,
              right: -4,
              bottom: -4,
              borderRadius: 26,
              borderColor: fg,
            },
            ring,
          ]}
        />
        {locked ? <Lock size={20} color={bg} strokeWidth={2} /> : <Unlock size={20} color={fg} strokeWidth={2} />}
      </View>
    </GestureDetector>
  );
}

/** "Treino pausado": what will be saved, Continue as the main action, partial save, two-tap discard. */
function PauseSheet({
  visible,
  snapshot,
  discardArmed,
  onResume,
  onSave,
  onDiscard,
}: {
  visible: boolean;
  snapshot: TimerSnapshot;
  discardArmed: boolean;
  onResume: () => void;
  onSave: () => void;
  onDiscard: () => void;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const c = tokens.c;
  const pct = snapshot.plan.totalPlannedDurationMs > 0 ? Math.min(1, snapshot.effectiveActiveMs / snapshot.plan.totalPlannedDurationMs) : 0;
  const canSave = snapshot.effectiveActiveMs >= 5_000;
  const stat = (v: string, l: string) => (
    <View style={{ flex: 1 }}>
      <Txt num style={{ fontSize: 20, fontWeight: '700' }}>
        {v}
      </Txt>
      <Txt variant="footnote" tone="secondary">
        {l}
      </Txt>
    </View>
  );
  return (
    <Sheet visible={visible} onClose={onResume} testID="player-pause-sheet">
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          marginBottom: 14,
        }}
      >
        <Tile icon={Pause} bg={c.sunken} fg={c.text} size={42} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt variant="title3">{t('ui.player.pausedTitle')}</Txt>
          <Txt variant="footnote" tone="secondary">
            {snapshot.plan.workoutName}
          </Txt>
        </View>
      </View>
      <View style={{ backgroundColor: c.sunken, borderRadius: 16, padding: 14 }}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {stat(formatDurationClock(snapshot.effectiveActiveMs), t('ui.player.active'))}
          {stat(`${snapshot.completedWorkSetsCount}/${snapshot.plan.totalWorkSets}`, t('ui.player.sets'))}
          {stat(`${Math.round(pct * 100)}%`, t('ui.player.ofPlan'))}
        </View>
        <View style={{ marginTop: 12 }}>
          <Bar progress={pct} color={c.workout} track={c.canvas} />
        </View>
      </View>
      <View style={{ gap: 8, marginTop: 16 }}>
        <Button label={t('ui.player.continue')} icon={Play} block onPress={onResume} />
        {canSave ? (
          <Button label={t('ui.player.savePartial')} kind="tonal" block onPress={onSave} />
        ) : (
          <Txt variant="footnote" tone="tertiary" oneLine={false} style={{ textAlign: 'center', paddingVertical: 8 }}>
            {t('ui.player.tooShort')}
          </Txt>
        )}
        <Pressable
          onPress={onDiscard}
          accessibilityRole="button"
          style={{
            height: 44,
            borderRadius: 10,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: discardArmed ? c.dangerSoft : 'transparent',
          }}
        >
          <Txt variant="calloutStrong" style={{ color: c.danger }}>
            {discardArmed ? t('ui.player.discardConfirm') : t('ui.player.discard')}
          </Txt>
        </Pressable>
      </View>
    </Sheet>
  );
}

/**
 * Player background that cross-fades between phase colors (350 ms) instead of switching abruptly.
 * The text color still switches at once, so contrast is never compromised mid-transition.
 */
function PhaseBackground({ color, style, testID, children }: { color: string; style: object; testID?: string; children: React.ReactNode }) {
  const reduce = useReducedMotion();
  const from = useSharedValue(color);
  const to = useSharedValue(color);
  const t = useSharedValue(1);
  useEffect(() => {
    if (to.get() === color) return;
    from.set(to.get());
    to.set(color);
    t.set(0);
    t.set(reduce ? 1 : withTiming(1, { duration: 350, easing: Easing.out(Easing.quad) }));
  }, [color, reduce, from, to, t]);
  const anim = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(t.get(), [0, 1], [from.get(), to.get()]) }));
  return (
    <Animated.View testID={testID} style={[style, anim]}>
      {children}
    </Animated.View>
  );
}

