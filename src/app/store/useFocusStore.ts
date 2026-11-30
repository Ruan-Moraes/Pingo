import { create } from 'zustand';
import {
  addCompanionCoins,
  addManualFocusSession,
  COMPANION_REWARDS,
  computeFocusStreak,
  DEFAULT_FOCUS_SETTINGS,
  deleteFocusSession,
  deleteFocusTask,
  equipCompanionItem,
  getCompanion,
  getFocusDailyGoal,
  getFocusDayProgress,
  getFocusSettings,
  getFocusTask,
  getFocusTasks,
  MIN_RECORDED_FOCUS_MS,
  purchaseCompanionItem,
  recordFocusSession,
  reorderFocusTasks,
  setFocusDailyGoal,
  setFocusTaskDone,
  updateFocusSession,
  updateFocusSettings,
  upsertFocusTask,
  type CompanionSlot,
  type CompanionState,
  type FocusDayProgress,
  type FocusPhaseKind,
  type FocusSessionStatus,
  type FocusSettings,
  type FocusStreak,
  type FocusTask,
  type PurchaseResult,
} from '@/entities/focus';
import { cancelFocusAlerts, scheduleFocusAlerts, type PlannedPhaseEnd } from '@/features/run-focus-session/alerts';
import { endFocusLiveStatus, updateFocusLiveStatus } from '@/features/run-focus-session/liveStatus';
import { syncNotificationChannels } from '@/features/schedule-hydration-reminders';
import {
  FocusEngine,
  phaseDuration,
  type FocusCheckpoint,
  type FocusCycleConfig,
  type FocusEngineEvent,
  type FocusPhaseRecord,
  type FocusSnapshot,
} from '@/features/run-focus-session/focusEngine';
import { audioEngine } from '@/shared/audio/audioEngine';
import { deepEqual } from '@/shared/lib/deepEqual';
import { KV_KEYS, kvStore } from '@/shared/lib/kvStore';
import { getLogicalDateKey } from '@/shared/lib/logicalDate';
import { setFocusReminderSuppression } from '@/shared/lib/reminderSuppression';
import { setFocusForeground } from '@/shared/notifications';
import { useHydroTempoStore } from './useHydroTempoStore';

/** How the companion feels; drives its face and pose. */
export type CompanionMood = 'idle' | 'focused' | 'happy' | 'drinking' | 'sad' | 'sleepy';

interface StoredCheckpoint {
  engine: FocusCheckpoint;
  /** Logical day the cycle belongs to; a new day restarts the long-break count. */
  logicalDate: string;
  /** Water was already rewarded during the current break. */
  breakWaterRewarded: boolean;
}

export const toCycleConfig = (s: FocusSettings): FocusCycleConfig => ({
  workMs: s.workMin * 60_000,
  shortBreakMs: s.shortBreakMin * 60_000,
  longBreakMs: s.longBreakMin * 60_000,
  longBreakEvery: s.longBreakEvery,
  autoStartBreaks: s.autoStartBreaks,
  autoStartFocus: s.autoStartFocus,
});

let engine: FocusEngine | null = null;
let moodTimer: ReturnType<typeof setTimeout> | null = null;
/** How long a reaction (session done, abandoned) shows before the companion follows the timer again. */
const MOOD_HOLD_MS = 6000;
let breakWaterRewarded = false;
let cycleDate = '';

function getEngine(settings: FocusSettings): FocusEngine {
  if (!engine) engine = new FocusEngine(toCycleConfig(settings));
  return engine;
}

function keepIfSame<T>(prev: T, next: T): T {
  return deepEqual(prev, next) ? prev : next;
}

function hydro() {
  return useHydroTempoStore.getState();
}

function logicalDateOf(wallMs: number): string {
  const { profile } = hydro();
  return getLogicalDateKey(new Date(wallMs), profile.wakeTimeMin, profile.sleepTimeMin, profile.dayRolloverMode);
}

interface FocusStoreState {
  ready: boolean;
  settings: FocusSettings;
  dailyGoal: number;
  today: FocusDayProgress;
  streak: FocusStreak;
  tasks: FocusTask[];
  companion: CompanionState;
  selectedTaskId: string | null;
  snapshot: FocusSnapshot;
  /** Short-lived reaction of the companion (session done, abandoned). */
  mood: CompanionMood;
  /** Coins earned by the last finished focus session, for the "+N" pop. */
  lastReward: { coins: number; at: number } | null;
  /** Bumped on every data change, for memoized reads (stats, history). */
  revision: number;

  init: () => void;
  refresh: () => void;
  tick: () => void;

  start: () => void;
  pause: () => void;
  resume: () => void;
  /** Ends focus early (abandoned) or skips a break. */
  stopEarly: () => void;
  resetCycle: () => void;
  /** The app went to the background during a phase. */
  noteAppLeft: () => void;
  /** Water was logged during a break from the focus screen. */
  noteBreakWater: (ml: number) => void;

  saveSettings: (patch: Partial<FocusSettings>) => void;
  setDailyGoal: (n: number) => void;

  selectTask: (id: string | null) => void;
  saveTask: (input: { id?: string; title: string; colorHex: string; estimatedPomodoros: number }) => FocusTask;
  setTaskDone: (id: string, done: boolean) => void;
  removeTask: (id: string) => void;
  reorderTasks: (ids: string[]) => void;

  addManualSession: (input: { logicalDate: string; startedAt: Date; durationMin: number; taskId: string | null; note?: string | null }) => void;
  editSession: (id: string, patch: { actualMs?: number; status?: FocusSessionStatus; taskId?: string | null; note?: string | null }) => void;
  removeSession: (id: string) => void;

  buyItem: (itemId: string) => PurchaseResult;
  equipItem: (slot: CompanionSlot, itemId: string | null) => void;
}

const EMPTY_DAY: FocusDayProgress = { logicalDate: '', completed: 0, abandoned: 0, focusMs: 0, goal: 4 };

export const useFocusStore = create<FocusStoreState>((set, get) => {
  /** Shows a short reaction on the companion, then goes back to the timer's mood. */
  const react = (mood: CompanionMood) => {
    if (moodTimer) clearTimeout(moodTimer);
    set({ mood });
    moodTimer = setTimeout(() => {
      moodTimer = null;
      set({ mood: 'idle' });
    }, MOOD_HOLD_MS);
  };

  /** Persists the cycle so a killed app resumes it. */
  const persist = () => {
    if (!engine) return;
    const stored: StoredCheckpoint = { engine: engine.serialize(), logicalDate: cycleDate, breakWaterRewarded };
    kvStore.setJson(KV_KEYS.ACTIVE_FOCUS_CHECKPOINT, stored);
  };

  /** Alerts, reminder suppression and the foreground handler follow the running phase. */
  const syncSideEffects = (snap: FocusSnapshot) => {
    const { settings } = get();
    if (snap.state === 'RUNNING' && snap.endsAtWallMs) {
      const ends: PlannedPhaseEnd[] = [];
      const next1 = nextAfter(snap.phase, snap.completedInCycle, settings);
      ends.push({ phase: snap.phase, atMs: snap.endsAtWallMs, next: next1 });
      const autoNext = next1 === 'FOCUS' ? settings.autoStartFocus : settings.autoStartBreaks;
      if (autoNext) {
        const afterCount = snap.phase === 'FOCUS' ? snap.completedInCycle + 1 : next1 === 'FOCUS' && snap.phase === 'LONG_BREAK' ? 0 : snap.completedInCycle;
        const endNext = snap.endsAtWallMs + phaseDuration(toCycleConfig(settings), next1);
        ends.push({ phase: next1, atMs: endNext, next: nextAfter(next1, afterCount, settings) });
      }
      void scheduleFocusAlerts(ends, settings.breakWaterPrompt);
    } else {
      void cancelFocusAlerts();
    }

    // The lock-screen surface is the workout's while one runs.
    if (hydro().activePlan) {
      endFocusLiveStatus();
    } else {
      const next = nextAfter(snap.phase, snap.completedInCycle, settings);
      updateFocusLiveStatus(snap, { phase: next, minutes: Math.round(phaseDuration(toCycleConfig(settings), next) / 60_000) });
    }

    const quiet = snap.state !== 'IDLE' && snap.phase === 'FOCUS' && settings.muteWaterReminders;
    setFocusForeground(quiet);
    const until = quiet ? (snap.endsAtWallMs ?? Date.now() + snap.remainingMs) + 60_000 : null;
    setFocusReminderSuppression(until);
    void hydro().reconcileNotificationsNow(until);
  };

  const cue = (kind: 'start' | 'focusDone' | 'breakDone' | 'abandon') => {
    const { settings } = get();
    const app = hydro().settings;
    if (!settings.soundEnabled && !settings.vibrationEnabled) return;
    const sound = kind === 'focusDone' ? 'complete' : kind === 'breakDone' ? 'bell' : kind === 'start' ? 'soft' : 'rest';
    void audioEngine.playCue(sound, {
      volume: app.alertVolume,
      musicMode: settings.soundEnabled ? 'DUCK' : 'VIBRATE_ONLY',
      vibrationEnabled: settings.vibrationEnabled,
      hapticStyle: kind === 'focusDone' ? 'success' : kind === 'abandon' ? 'warning' : 'medium',
    });
  };

  /** Stores a finished phase and hands out the companion's rewards. Returns the coins earned. */
  const storeRecord = (record: FocusPhaseRecord): number => {
    const isFocus = record.kind === 'FOCUS';
    if (isFocus && record.status === 'ABANDONED' && record.actualMs < MIN_RECORDED_FOCUS_MS) return 0;
    if (!isFocus && record.actualMs <= 0) return 0;
    const logicalDate = logicalDateOf(record.startedAtWallMs || record.endedAtWallMs);
    recordFocusSession({
      taskId: record.taskId && getFocusTask(record.taskId) ? record.taskId : null,
      taskTitleSnapshot: record.taskTitle,
      logicalDate,
      kind: record.kind,
      startedAt: new Date(record.startedAtWallMs).toISOString(),
      endedAt: new Date(record.endedAtWallMs).toISOString(),
      timezoneOffsetMin: -new Date(record.startedAtWallMs).getTimezoneOffset(),
      plannedMs: record.plannedMs,
      actualMs: record.actualMs,
      pausedMs: record.pausedMs,
      status: record.status,
      interruptions: record.interruptions,
      waterMlDuring: record.waterMlDuring,
      source: 'TIMER',
      note: null,
    });
    if (!isFocus || record.status !== 'COMPLETED') return 0;

    let coins = COMPANION_REWARDS.focusCompleted;
    const goal = getFocusDailyGoal(logicalDate);
    const day = getFocusDayProgress(logicalDate, goal);
    if (day.completed === goal) {
      coins += COMPANION_REWARDS.dailyGoalMet;
      const streak = computeFocusStreak(logicalDate);
      if (streak.current > 0 && streak.current % 7 === 0) coins += COMPANION_REWARDS.weeklyStreak;
    }
    addCompanionCoins(coins);
    return coins;
  };

  const handleEvents = (events: FocusEngineEvent[], live: boolean) => {
    if (events.length === 0) return;
    let coins = 0;
    let mood: CompanionMood | null = null;
    for (const ev of events) {
      coins += storeRecord(ev.record);
      if (ev.record.kind !== 'FOCUS') breakWaterRewarded = false;
      if (ev.record.kind === 'FOCUS') mood = 'happy';
    }
    if (live) {
      const last = events[events.length - 1]!;
      cue(last.record.kind === 'FOCUS' ? 'focusDone' : 'breakDone');
    }
    get().refresh();
    if (mood) react(mood);
    if (coins > 0) set({ lastReward: { coins, at: Date.now() } });
  };

  const publish = () => {
    if (!engine) return;
    const snap = engine.getSnapshot();
    set((s) => ({ snapshot: keepIfSame(s.snapshot, snap) }));
    return snap;
  };

  return {
    ready: false,
    settings: DEFAULT_FOCUS_SETTINGS,
    dailyGoal: 4,
    today: EMPTY_DAY,
    streak: { current: 0, best: 0 },
    tasks: [],
    companion: { coins: 0, lifetimeCoins: 0, equipped: {}, owned: [] },
    selectedTaskId: null,
    snapshot: new FocusEngine(toCycleConfig(DEFAULT_FOCUS_SETTINGS)).getSnapshot(),
    mood: 'idle',
    lastReward: null,
    revision: 0,

    init: () => {
      if (get().ready) return;
      const settings = getFocusSettings();
      const today = hydro().todayLogicalDate;
      const stored = kvStore.getJson<StoredCheckpoint>(KV_KEYS.ACTIVE_FOCUS_CHECKPOINT);
      if (stored?.engine?.version === 1) {
        engine = FocusEngine.restore(stored.engine);
        engine.updateConfig(toCycleConfig(settings));
        cycleDate = stored.logicalDate;
        breakWaterRewarded = stored.breakWaterRewarded;
      } else {
        engine = new FocusEngine(toCycleConfig(settings));
        cycleDate = today;
      }
      const savedTask = kvStore.getString(KV_KEYS.FOCUS_SELECTED_TASK);
      const selectedTaskId = savedTask && getFocusTask(savedTask) ? savedTask : null;
      set({ ready: true, settings, selectedTaskId });
      // The focus alert channel is only created while the module is on (it may have just been switched on).
      void syncNotificationChannels();
      // Phases that ended while the app was closed.
      handleEvents(engine.tick(), false);
      if (engine.getSnapshot().state === 'IDLE' && cycleDate !== today) {
        engine.reset();
        cycleDate = today;
      }
      get().refresh();
      const snap = publish();
      persist();
      if (snap) syncSideEffects(snap);
    },

    refresh: () => {
      const today = hydro().todayLogicalDate || logicalDateOf(Date.now());
      const dailyGoal = getFocusDailyGoal(today);
      const prev = get();
      set({
        dailyGoal,
        today: keepIfSame(prev.today, getFocusDayProgress(today, dailyGoal)),
        streak: keepIfSame(prev.streak, computeFocusStreak(today)),
        tasks: keepIfSame(prev.tasks, getFocusTasks()),
        companion: keepIfSame(prev.companion, getCompanion()),
        revision: prev.revision + 1,
      });
    },

    tick: () => {
      if (!engine) return;
      const events = engine.tick();
      if (events.length > 0) {
        handleEvents(events, true);
        persist();
        const snap = publish();
        if (snap) syncSideEffects(snap);
        return;
      }
      publish();
    },

    start: () => {
      const { settings, selectedTaskId, tasks } = get();
      const e = getEngine(settings);
      if (hydro().activePlan) return; // a workout is running
      const today = hydro().todayLogicalDate;
      if (cycleDate !== today && e.getSnapshot().state === 'IDLE') {
        e.reset();
        cycleDate = today;
      }
      const task = tasks.find((t) => t.id === selectedTaskId) ?? null;
      e.setTask({ taskId: task?.id ?? null, taskTitle: task?.title ?? null });
      e.start();
      if (e.getSnapshot().phase !== 'FOCUS') breakWaterRewarded = false;
      cue('start');
      persist();
      const snap = publish();
      if (snap) syncSideEffects(snap);
    },

    pause: () => {
      engine?.pause();
      persist();
      const snap = publish();
      if (snap) syncSideEffects(snap);
    },

    resume: () => {
      engine?.resume();
      persist();
      const snap = publish();
      if (snap) syncSideEffects(snap);
    },

    stopEarly: () => {
      if (!engine) return;
      const record = engine.stopEarly();
      if (record) {
        storeRecord(record);
        if (record.kind === 'FOCUS') cue('abandon');
        breakWaterRewarded = false;
        if (record.kind === 'FOCUS') react('sad');
      }
      get().refresh();
      persist();
      const snap = publish();
      if (snap) syncSideEffects(snap);
    },

    resetCycle: () => {
      engine?.reset();
      cycleDate = hydro().todayLogicalDate;
      persist();
      const snap = publish();
      if (snap) syncSideEffects(snap);
    },

    noteAppLeft: () => {
      if (!engine || !get().settings.strictMode) return;
      const snap = engine.getSnapshot();
      if (snap.state === 'RUNNING' && snap.phase === 'FOCUS') {
        engine.addInterruption();
        persist();
        react('sad');
        publish();
      }
    },

    noteBreakWater: (ml) => {
      if (!engine) return;
      const snap = engine.getSnapshot();
      if (snap.state === 'IDLE' || snap.phase === 'FOCUS') return;
      engine.addWater(ml);
      if (!breakWaterRewarded) {
        breakWaterRewarded = true;
        addCompanionCoins(COMPANION_REWARDS.waterOnBreak);
        set({ lastReward: { coins: COMPANION_REWARDS.waterOnBreak, at: Date.now() } });
      }
      persist();
      get().refresh();
      publish();
    },

    saveSettings: (patch) => {
      const settings = updateFocusSettings(patch);
      engine?.updateConfig(toCycleConfig(settings));
      set({ settings });
      persist();
      const snap = publish();
      if (snap) syncSideEffects(snap);
    },

    setDailyGoal: (n) => {
      setFocusDailyGoal(n, hydro().todayLogicalDate);
      get().refresh();
    },

    selectTask: (id) => {
      if (id) kvStore.setString(KV_KEYS.FOCUS_SELECTED_TASK, id);
      else kvStore.remove(KV_KEYS.FOCUS_SELECTED_TASK);
      set({ selectedTaskId: id });
      // A running session switches task too, so its time lands on the new one.
      const task = get().tasks.find((t) => t.id === id) ?? null;
      engine?.setTask({ taskId: task?.id ?? null, taskTitle: task?.title ?? null });
      persist();
      publish();
    },

    saveTask: (input) => {
      const task = upsertFocusTask(input);
      get().refresh();
      return task;
    },

    setTaskDone: (id, done) => {
      setFocusTaskDone(id, done);
      if (done && get().selectedTaskId === id) get().selectTask(null);
      get().refresh();
    },

    removeTask: (id) => {
      deleteFocusTask(id);
      if (get().selectedTaskId === id) get().selectTask(null);
      get().refresh();
    },

    reorderTasks: (ids) => {
      reorderFocusTasks(ids);
      get().refresh();
    },

    addManualSession: (input) => {
      const task = input.taskId ? getFocusTask(input.taskId) : null;
      addManualFocusSession({ ...input, taskId: task?.id ?? null, taskTitleSnapshot: task?.title ?? null });
      get().refresh();
    },

    editSession: (id, patch) => {
      const task = patch.taskId ? getFocusTask(patch.taskId) : null;
      updateFocusSession(id, {
        ...patch,
        ...(patch.taskId !== undefined ? { taskId: task?.id ?? null, taskTitleSnapshot: task?.title ?? null } : {}),
      });
      get().refresh();
    },

    removeSession: (id) => {
      deleteFocusSession(id);
      get().refresh();
    },

    buyItem: (itemId) => {
      const res = purchaseCompanionItem(itemId);
      if (res === 'ok') react('happy');
      get().refresh();
      return res;
    },

    equipItem: (slot, itemId) => {
      equipCompanionItem(slot, itemId);
      get().refresh();
    },
  };
});

function nextAfter(phase: FocusPhaseKind, completedInCycle: number, s: FocusSettings): FocusPhaseKind {
  if (phase !== 'FOCUS') return 'FOCUS';
  return completedInCycle + 1 >= s.longBreakEvery ? 'LONG_BREAK' : 'SHORT_BREAK';
}

/** Whether a focus cycle is on screen right now (running or paused). */
export function isFocusActive(): boolean {
  return useFocusStore.getState().snapshot.state !== 'IDLE';
}

// Day rollovers, restores, resets and water logs all go through the main store's refresh: follow it.
useHydroTempoStore.subscribe((s, prev) => {
  const focus = useFocusStore.getState();
  if (!focus.ready) return;
  // A workout started while focusing: pause the focus cycle and hand the lock screen to the workout.
  if (s.activePlan && !prev.activePlan) {
    endFocusLiveStatus();
    if (focus.snapshot.state === 'RUNNING') focus.pause();
  }
  if (s.dataRevision === prev.dataRevision) return;
  if (s.todayLogicalDate !== prev.todayLogicalDate || s.settings !== prev.settings) {
    // A backup restore or factory reset replaces the focus settings too.
    const settings = getFocusSettings();
    engine?.updateConfig(toCycleConfig(settings));
    useFocusStore.setState({ settings });
  }
  // A factory reset removes the saved cycle: drop the one in memory too.
  if (engine && !kvStore.getString(KV_KEYS.ACTIVE_FOCUS_CHECKPOINT)) {
    engine = new FocusEngine(toCycleConfig(getFocusSettings()));
    breakWaterRewarded = false;
    cycleDate = s.todayLogicalDate;
    void cancelFocusAlerts();
    endFocusLiveStatus();
    setFocusReminderSuppression(null);
    setFocusForeground(false);
    useFocusStore.setState({ snapshot: engine.getSnapshot(), selectedTaskId: null, mood: 'idle' });
  }
  focus.refresh();
});
