import { create } from 'zustand';
import {
  DEFAULT_APP_SETTINGS,
  getAppSettings,
  restoreDefaultAppSettings,
  updateAppSettings,
  type AppSettings,
} from '@/entities/app-settings';
import {
  computeStreaks,
  getCurrentWorkoutGoalProgress,
  setWorkoutGoal,
  toggleManualRestDay,
  type CurrentWorkoutGoalProgress,
  type StreaksSummary,
  type WorkoutGoalConfig,
} from '@/entities/goal';
import {
  addHydrationLog,
  addWorkoutHydrationBonusForDate,
  subtractWorkoutHydrationBonusForDate,
  getActiveHydrationGoalConfig,
  updateHydrationLog,
  linkHydrationLogsToSession,
  archiveContainer,
  deleteHydrationLog,
  getActiveContainers,
  getHydrationProgressForDate,
  reorderContainers,
  setDailyHydrationGoal,
  upsertContainer,
  type BeverageType,
  type DailyHydrationProgress,
  type HydrationContainer,
} from '@/entities/hydration-log';
import {
  getUserProfile,
  updateUserProfile,
  type UserProfile,
} from '@/entities/user-profile';
import {
  compileQuickTimerPlan,
  compileWorkoutTimeline,
  deleteWorkoutSafe,
  duplicateWorkout,
  getActiveWorkouts,
  getWorkoutById,
  reorderWorkouts,
  toggleWorkoutFavorite,
  upsertWorkout,
  type CompiledWorkoutPlan,
  type QuickTimerParams,
  type UpsertWorkoutInput,
  type Workout,
} from '@/entities/workout';
import {
  deleteWorkoutSession,
  recordWorkoutSession,
  type WorkoutSessionRecord,
  type WorkoutSessionStatus,
} from '@/entities/workout-session';
import {
  clearHistorySelective,
  performFactoryReset,
} from '@/features/backup-restore-data/local';
import { calculateScientificHydrationGoal, calculateWorkoutHydrationBonusMl } from '@/features/calculate-hydration-goal';
import type { ActiveWorkoutCheckpoint } from '@/features/run-workout-session/timerEngine';
import {
  consumeColdStartNotificationResponse,
  initializeNotificationRuntime,
  syncNotificationChannels,
  type NotificationResponseOutcome,
} from '@/features/schedule-hydration-reminders';
import {
  clearWorkoutBackgroundNotifications,
  endOrphanedWorkoutLiveStatus,
  endWorkoutLiveStatus,
} from '@/features/workout-live-status';
import { refreshHydrationSurfaces } from '@/app/bootstrap/hydrationSurfaces';
import type { NotificationKind } from '@/shared/notifications';
import { audioEngine } from '@/shared/audio/audioEngine';
import { getDb } from '@/shared/db/client';
import { applyAppLocale, i18n, resolveEffectiveLocale, type SupportedLocale } from '@/shared/i18n';
import { deepEqual } from '@/shared/lib/deepEqual';
import { getLogicalDateKey } from '@/shared/lib/logicalDate';
import { KV_KEYS, kvStore } from '@/shared/lib/kvStore';
import { effectiveSuppressUntil } from '@/shared/lib/reminderSuppression';
import type { VolumeUnit } from '@/shared/lib/units';

/** Water logged during the running workout, linked to the session when it is saved. */
const pendingSessionWater = new Map<string, string[]>();

/**
 * What a refresh re-reads. Logging water only touches the day's progress and streaks, so it skips the
 * workout tree (all blocks + exercises) and the settings/profile reads.
 */
export type RefreshScope = 'all' | 'hydration';

/** Keeps the previous object when the data is identical, so selectors don't re-render on equal data. */
function keepIfSame<T>(prev: T, next: T): T {
  return deepEqual(prev, next) ? prev : next;
}

/** Rapid taps (several glasses in a row) reschedule reminders once, after the burst. */
let reconcileTimer: ReturnType<typeof setTimeout> | null = null;
const RECONCILE_DEBOUNCE_MS = 1200;

interface HydroTempoStoreState {
  isReady: boolean;
  effectiveLocale: SupportedLocale;
  todayLogicalDate: string;
  profile: UserProfile;
  settings: AppSettings;
  containers: HydrationContainer[];
  todayHydration: DailyHydrationProgress;
  workouts: Workout[];
  streaks: StreaksSummary;
  workoutGoalProgress: CurrentWorkoutGoalProgress;
  scheduledRemindersCount: number;
  nextReminderAt: Date | null;
  lastLoggedHydrationId: string | null;
  orphanedCheckpoint: ActiveWorkoutCheckpoint | null;
  activePlan: CompiledWorkoutPlan | null;
  resumingCheckpoint: ActiveWorkoutCheckpoint | null;
  dataRevision: number;
  /** Last quick timers started (most recent first, max 3), for the Today shortcuts. */
  recentQuickTimers: QuickTimerParams[];
  /** A notification tap waiting for navigation to be ready (cold start included). */
  pendingNotificationOpen: NotificationKind | null;
  clearPendingNotificationOpen: () => void;

  bootstrap: () => Promise<void>;
  /** Re-reads persisted state in one `set`; `extra` is merged into the same update (one render wave). */
  refreshAll: (scope?: RefreshScope, extra?: Partial<HydroTempoStoreState>) => void;
  /** Debounced `reconcileNotificationsNow` for high-frequency actions (water logging). */
  scheduleReconcile: () => void;
  reconcileNotificationsNow: (suppressUntilMs?: number | null) => Promise<void>;

  // Profile & Settings
  saveProfile: (patch: Partial<Omit<UserProfile, 'updatedAt'>>) => void;
  saveSettings: (patch: Partial<Omit<AppSettings, 'updatedAt'>>) => Promise<void>;
  resetSettingsToDefault: () => Promise<void>;

  // Hydration & Containers
  quickLogContainer: (container: HydrationContainer, workoutSessionId?: string | null) => string;
  logCustomWater: (params: {
    value: number;
    unit: VolumeUnit;
    logicalDate?: string;
    loggedAtIso?: string;
    beverageType?: BeverageType;
  }) => string;
  undoLastWaterLog: () => void;
  removeHydrationEntry: (logId: string) => void;
  setHydrationGoal: (value: number, unit: VolumeUnit, mode: 'CALCULATED' | 'MANUAL') => void;
  applyPostWorkoutWaterBonus: (bonusMl: number, logicalDate?: string) => void;
  undoPostWorkoutWaterBonus: (bonusMl: number, logicalDate?: string) => void;
  /** Edits an existing water entry (volume and/or drink). */
  editHydrationEntry: (logId: string, patch: { volumeMl: number; beverageType?: BeverageType; loggedAtIso?: string }) => void;
  saveContainer: (input: {
    id?: string;
    name: string;
    iconKey: string;
    colorHex: string;
    value: number;
    unit: VolumeUnit;
    isWorkoutDefault?: boolean;
    showInNotifications?: boolean;
  }) => void;
  moveContainer: (id: string, direction: 'up' | 'down') => void;
  removeContainer: (id: string) => void;

  // Workouts & Goals
  saveWorkout: (input: UpsertWorkoutInput) => Workout;
  cloneWorkout: (id: string) => Workout | null;
  toggleFavorite: (id: string) => void;
  moveWorkout: (id: string, targetId: string) => void;
  removeWorkout: (id: string) => void;
  removeSessionRecord: (sessionId: string) => void;
  saveWorkoutGoalConfig: (
    input: Omit<WorkoutGoalConfig, 'id' | 'effectiveFromDate'>,
  ) => void;
  toggleRestDayOnDate: (logicalDate: string) => void;

  // Active Session Orchestration & Checkpoint Recovery
  prepareWorkoutExecution: (workoutId: string) => boolean;
  prepareQuickTimerExecution: (params: QuickTimerParams) => void;
  /** Pauses water reminders until tomorrow's wake-up time. */
  pauseRemindersUntilTomorrow: () => Promise<void>;
  resumeReminders: () => Promise<void>;
  prepareResumeCheckpointExecution: () => boolean;
  savePartialOrphanedCheckpoint: () => WorkoutSessionRecord | null;
  discardOrphanedCheckpoint: () => void;
  /** Ends the running workout without saving a session (two-tap discard in the player). */
  discardActiveWorkout: () => void;
  finalizeWorkoutSession: (params: {
    sessionId: string;
    plan: CompiledWorkoutPlan;
    logicalDate: string;
    startedAtIso: string;
    effectiveActiveMs: number;
    totalPausedMs: number;
    completedBlocks: number;
    completedSets: number;
    status: WorkoutSessionStatus;
  }) => { session: WorkoutSessionRecord; suggestedBonusMl: number };

  // Data Management
  clearHistoryOnly: () => Promise<void>;
  factoryResetAll: () => Promise<void>;
}

const initialDummySummary: DailyHydrationProgress = {
  logicalDate: '2026-01-01',
  baseGoalMl: 2200,
  workoutBonusMl: 0,
  totalGoalMl: 2200,
  consumedEffectiveMl: 0,
  remainingMl: 2200,
  excessMl: 0,
  percentage: 0,
  goalMet: false,
  logs: [],
};

export const useHydroTempoStore = create<HydroTempoStoreState>((set, get) => ({
  isReady: false,
  effectiveLocale: 'pt-BR',
  todayLogicalDate: '2026-01-01',
  profile: {
    displayName: null,
    biologicalSex: 'UNSPECIFIED',
    weightGrams: null,
    weightOriginalVal: null,
    weightOriginalUnit: null,
    birthYear: null,
    activityLevel: 'LIGHT',
    wakeTimeMin: 420,
    sleepTimeMin: 1380,
    dayRolloverMode: 'AUTO_SLEEP',
    updatedAt: '',
  },
  settings: DEFAULT_APP_SETTINGS,
  containers: [],
  todayHydration: initialDummySummary,
  workouts: [],
  streaks: {
    hydrationCurrentStreak: 0,
    hydrationBestStreak: 0,
    workoutCurrentStreak: 0,
    workoutBestStreak: 0,
  },
  workoutGoalProgress: {
    goal: {
      id: 'default',
      effectiveFromDate: '2000-01-01',
      goalType: 'WEEKLY_SESSIONS',
      targetValue: 4,
      completionCriteria: 'PCT_80',
      minValidMinutes: 15,
      restDaysMask: 1,
    },
    doneValue: 0,
    targetValue: 4,
    percentage: 0,
    isRestDayToday: false,
  },
  scheduledRemindersCount: 0,
  nextReminderAt: null,
  lastLoggedHydrationId: null,
  orphanedCheckpoint: null,
  activePlan: null,
  resumingCheckpoint: null,
  dataRevision: 0,
  recentQuickTimers: [],
  pendingNotificationOpen: null,

  clearPendingNotificationOpen: () => set({ pendingNotificationOpen: null }),

  bootstrap: async () => {
    getDb(); // Initializes WAL + Migrations + Default Seeds
    getUserProfile(); // ensures the profile row exists
    const settings = getAppSettings();
    const effectiveLocale = await applyAppLocale(settings.localeMode);

    const onNotificationOutcome = (outcome: NotificationResponseOutcome) => {
      if (outcome.type === 'water_logged') {
        get().refreshAll('all');
        void get().reconcileNotificationsNow();
      } else if (outcome.type === 'open') {
        set({ pendingNotificationOpen: outcome.kind });
      }
    };
    initializeNotificationRuntime(onNotificationOutcome);

    const orphan = kvStore.getJson<ActiveWorkoutCheckpoint>(
      KV_KEYS.ACTIVE_WORKOUT_CHECKPOINT,
    );

    get().refreshAll();
    set({
      isReady: true,
      effectiveLocale,
      orphanedCheckpoint: orphan,
      recentQuickTimers: kvStore.getJson<QuickTimerParams[]>(KV_KEYS.RECENT_QUICK_TIMERS) ?? [],
    });

    // A session that died with the app leaves its lock-screen surface behind.
    if (!orphan) endOrphanedWorkoutLiveStatus();

    // A tap that launched the app never reaches the live listener.
    onNotificationOutcome(await consumeColdStartNotificationResponse());

    await get().reconcileNotificationsNow();
  },

  refreshAll: (scope = 'all', extra) => {
    const prev = get();
    const full = scope === 'all';
    const profile = full ? getUserProfile() : prev.profile;
    const settings = full ? getAppSettings() : prev.settings;
    const todayLogicalDate = getLogicalDateKey(new Date(), profile.wakeTimeMin, profile.sleepTimeMin, profile.dayRolloverMode);
    // A day rollover invalidates everything that is keyed by "today".
    const dayChanged = todayLogicalDate !== prev.todayLogicalDate;
    const todayHydration = getHydrationProgressForDate(todayLogicalDate);
    const streaks = computeStreaks(todayLogicalDate);
    const patch: Partial<HydroTempoStoreState> = {
      todayLogicalDate,
      todayHydration: keepIfSame(prev.todayHydration, todayHydration),
      streaks: keepIfSame(prev.streaks, streaks),
    };
    if (full || dayChanged) {
      patch.profile = keepIfSame(prev.profile, profile);
      patch.settings = keepIfSame(prev.settings, settings);
      patch.effectiveLocale = resolveEffectiveLocale(settings.localeMode);
      patch.containers = keepIfSame(prev.containers, getActiveContainers());
      patch.workouts = keepIfSame(prev.workouts, getActiveWorkouts());
      patch.workoutGoalProgress = keepIfSame(prev.workoutGoalProgress, getCurrentWorkoutGoalProgress(todayLogicalDate, settings.firstDayOfWeek));
    }
    set({ ...patch, ...extra, dataRevision: prev.dataRevision + 1 });
  },

  scheduleReconcile: () => {
    if (reconcileTimer) clearTimeout(reconcileTimer);
    reconcileTimer = setTimeout(() => {
      reconcileTimer = null;
      void get().reconcileNotificationsNow();
    }, RECONCILE_DEBOUNCE_MS);
  },

  reconcileNotificationsNow: async (suppressUntilMs) => {
    const { profile, settings, effectiveLocale, todayLogicalDate, todayHydration, streaks, containers } = get();
    // Re-plans the reminders and refreshes the home-screen widget together, reusing today's data from the
    // last refresh instead of reading it again (it is only used if still the same logical day).
    const res = await refreshHydrationSurfaces({
      profile,
      settings,
      locale: effectiveLocale,
      suppressUntilEpochMs: effectiveSuppressUntil(suppressUntilMs),
      today: { logicalDate: todayLogicalDate, progress: todayHydration, streaks, containers },
    });
    set({
      scheduledRemindersCount: res.scheduledCount,
      nextReminderAt: res.nextTriggerAt,
    });
  },

  saveProfile: (patch) => {
    const next = updateUserProfile(patch);
    // In automatic mode the water goal follows the profile (v2 "Automática").
    const today = get().todayLogicalDate;
    if (getActiveHydrationGoalConfig(today).mode === 'CALCULATED' && next) {
      const calc = calculateScientificHydrationGoal({
        weightGrams: next.weightGrams,
        biologicalSex: next.biologicalSex,
        birthYear: next.birthYear,
        activityLevel: next.activityLevel,
      });
      setDailyHydrationGoal({ value: calc.suggestedFluidGoalMl, unit: 'ml', mode: 'CALCULATED', effectiveDate: today });
    }
    get().refreshAll();
    void get().reconcileNotificationsNow();
  },

  saveSettings: async (patch) => {
    const prevLocale = get().effectiveLocale;
    const next = updateAppSettings(patch);
    const effectiveLocale = await applyAppLocale(next.localeMode);
    set({ effectiveLocale });
    if (effectiveLocale !== prevLocale) void syncNotificationChannels();
    get().refreshAll();
    await get().reconcileNotificationsNow();
  },

  resetSettingsToDefault: async () => {
    const next = restoreDefaultAppSettings();
    const effectiveLocale = await applyAppLocale(next.localeMode);
    set({ effectiveLocale });
    get().refreshAll();
    await get().reconcileNotificationsNow();
  },

  quickLogContainer: (container, workoutSessionId = null) => {
    const { todayLogicalDate, settings } = get();
    const log = addHydrationLog({
      logicalDate: todayLogicalDate,
      containerId: container.id,
      containerNameSnapshot: container.name,
      // The session row is only created when the workout ends; link it then (see finalizeWorkoutSession).
      workoutSessionId: null,
      beverageType: settings.beverageTypesEnabled ? container.defaultBeverageType : 'WATER',
      value: container.originalValue,
      unit: container.originalUnit,
      source: workoutSessionId ? 'IN_WORKOUT' : 'APP_QUICK',
    });

    if (settings.reminderSoundId !== 'mute' && !workoutSessionId) {
      void audioEngine.playCue('droplet', {
        volume: settings.alertVolume * 0.65,
        musicMode: 'MIX',
        vibrationEnabled: settings.vibrationEnabled,
        hapticStyle: 'light',
      });
    }

    if (workoutSessionId) {
      pendingSessionWater.set(workoutSessionId, [...(pendingSessionWater.get(workoutSessionId) ?? []), log.id]);
    }
    get().refreshAll('hydration', { lastLoggedHydrationId: log.id });
    get().scheduleReconcile();
    return log.id;
  },

  logCustomWater: ({ value, unit, logicalDate, loggedAtIso, beverageType }) => {
    const targetDate = logicalDate ?? get().todayLogicalDate;
    const isRetro = targetDate !== get().todayLogicalDate || Boolean(loggedAtIso);
    const log = addHydrationLog({
      logicalDate: targetDate,
      loggedAtIso,
      beverageType: beverageType ?? 'WATER',
      value,
      unit,
      source: isRetro ? 'RETROACTIVE' : 'APP_CUSTOM',
    });
    get().refreshAll('hydration', { lastLoggedHydrationId: log.id });
    if (!isRetro) {
      get().scheduleReconcile();
    }
    return log.id;
  },

  undoLastWaterLog: () => {
    const lastId = get().lastLoggedHydrationId;
    if (!lastId) return;
    deleteHydrationLog(lastId);
    get().refreshAll('hydration', { lastLoggedHydrationId: null });
    get().scheduleReconcile();
  },

  removeHydrationEntry: (logId) => {
    const affectedDate = deleteHydrationLog(logId);
    get().refreshAll('hydration');
    if (affectedDate === get().todayLogicalDate) {
      get().scheduleReconcile();
    }
  },

  setHydrationGoal: (value, unit, mode) => {
    setDailyHydrationGoal({
      value,
      unit,
      mode,
      effectiveDate: get().todayLogicalDate,
    });
    get().refreshAll();
    void get().reconcileNotificationsNow();
  },

  applyPostWorkoutWaterBonus: (bonusMl, logicalDate) => {
    addWorkoutHydrationBonusForDate(logicalDate ?? get().todayLogicalDate, bonusMl);
    get().refreshAll('hydration');
    get().scheduleReconcile();
  },

  undoPostWorkoutWaterBonus: (bonusMl, logicalDate) => {
    subtractWorkoutHydrationBonusForDate(logicalDate ?? get().todayLogicalDate, bonusMl);
    get().refreshAll('hydration');
    get().scheduleReconcile();
  },

  editHydrationEntry: (logId, patch) => {
    updateHydrationLog(logId, {
      value: patch.volumeMl,
      unit: 'ml',
      beverageType: patch.beverageType,
      loggedAtIso: patch.loggedAtIso,
    });
    get().refreshAll('hydration');
    get().scheduleReconcile();
  },

  saveContainer: (input) => {
    upsertContainer(input);
    get().refreshAll();
    void get().reconcileNotificationsNow();
  },

  moveContainer: (id, direction) => {
    const list = [...get().containers];
    const idx = list.findIndex((c) => c.id === id);
    if (idx < 0) return;
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= list.length) return;
    const temp = list[idx]!;
    list[idx] = list[targetIdx]!;
    list[targetIdx] = temp;
    reorderContainers(list.map((c) => c.id));
    get().refreshAll();
    void get().reconcileNotificationsNow();
  },

  removeContainer: (id) => {
    archiveContainer(id);
    get().refreshAll();
    void get().reconcileNotificationsNow();
  },

  saveWorkout: (input) => {
    const saved = upsertWorkout(input);
    get().refreshAll();
    return saved;
  },

  cloneWorkout: (id) => {
    const suffix =
      get().effectiveLocale === 'en-US'
        ? '(Copy)'
        : get().effectiveLocale === 'es-ES'
          ? '(Copia)'
          : '(Cópia)';
    const cloned = duplicateWorkout(id, suffix);
    get().refreshAll();
    return cloned;
  },

  toggleFavorite: (id) => {
    toggleWorkoutFavorite(id);
    get().refreshAll();
  },

  moveWorkout: (id, targetId) => {
    const orderedIds = get().workouts.map((w) => w.id);
    const index = orderedIds.indexOf(id);
    const targetIndex = orderedIds.indexOf(targetId);
    if (index < 0 || targetIndex < 0 || index === targetIndex) return;
    orderedIds[index] = targetId;
    orderedIds[targetIndex] = id;
    reorderWorkouts(orderedIds);
    get().refreshAll();
  },

  removeWorkout: (id) => {
    deleteWorkoutSafe(id);
    get().refreshAll();
  },

  removeSessionRecord: (sessionId) => {
    deleteWorkoutSession(sessionId);
    get().refreshAll();
  },

  saveWorkoutGoalConfig: (input) => {
    setWorkoutGoal({
      ...input,
      effectiveDate: get().todayLogicalDate,
    });
    get().refreshAll();
  },

  toggleRestDayOnDate: (logicalDate) => {
    toggleManualRestDay(logicalDate);
    get().refreshAll();
  },

  prepareWorkoutExecution: (workoutId) => {
    const workout = getWorkoutById(workoutId);
    if (!workout) return false;
    const { settings } = get();
    const compiled = compileWorkoutTimeline(workout, settings, {
      prep: i18n.t('workouts.player.phases.PREP'),
      rest: i18n.t('workouts.player.phases.REST'),
      transition: i18n.t('workouts.player.phases.TRANSITION'),
    });

    if (settings.workoutHydrationMode === 'SUPPRESS_WORK') {
      void get().reconcileNotificationsNow(
        Date.now() + compiled.totalPlannedDurationMs + 5 * 60_000,
      );
    }

    set({ activePlan: compiled, resumingCheckpoint: null });
    return true;
  },

  prepareQuickTimerExecution: (params) => {
    const { settings } = get();
    const compiled = compileQuickTimerPlan(params, settings);
    if (settings.workoutHydrationMode === 'SUPPRESS_WORK' && !compiled.isStopwatch) {
      void get().reconcileNotificationsNow(
        Date.now() + compiled.totalPlannedDurationMs + 5 * 60_000,
      );
    }
    const same = (a: QuickTimerParams) =>
      a.mode === params.mode &&
      a.workSeconds === params.workSeconds &&
      a.restSeconds === params.restSeconds &&
      a.setsCount === params.setsCount;
    const recentQuickTimers = [params, ...get().recentQuickTimers.filter((r) => !same(r))].slice(0, 3);
    kvStore.setJson(KV_KEYS.RECENT_QUICK_TIMERS, recentQuickTimers);
    set({ activePlan: compiled, resumingCheckpoint: null, recentQuickTimers });
  },

  pauseRemindersUntilTomorrow: async () => {
    const { profile } = get();
    const until = new Date();
    until.setDate(until.getDate() + 1);
    until.setHours(Math.floor(profile.wakeTimeMin / 60), profile.wakeTimeMin % 60, 0, 0);
    await get().saveSettings({ remindersPausedUntil: until.toISOString() });
  },

  resumeReminders: async () => {
    await get().saveSettings({ remindersPausedUntil: null, remindersEnabled: true });
  },

  prepareResumeCheckpointExecution: () => {
    const orphan = get().orphanedCheckpoint;
    if (!orphan) return false;
    set({
      activePlan: orphan.plan,
      resumingCheckpoint: orphan,
      orphanedCheckpoint: null,
    });
    return true;
  },

  savePartialOrphanedCheckpoint: () => {
    const orphan = get().orphanedCheckpoint;
    if (!orphan) return null;
    kvStore.remove(KV_KEYS.ACTIVE_WORKOUT_CHECKPOINT);
    set({ orphanedCheckpoint: null });

    if (orphan.effectiveActiveMs < 5_000) return null;
    const saved = recordWorkoutSession({
      id: orphan.sessionId,
      workoutId: orphan.plan.workoutId,
      isQuickTimer: orphan.plan.isQuickTimer,
      quickTimerMode: orphan.plan.quickTimerMode,
      workoutNameSnapshot: orphan.plan.workoutName,
      categorySnapshot: orphan.plan.category,
      structureSnapshotJson: JSON.stringify(orphan.plan.steps.slice(0, 30)),
      logicalDate: orphan.logicalDate,
      startedAt: orphan.startedAtIso,
      endedAt: new Date(orphan.lastCheckpointWallMs).toISOString(),
      timezoneOffsetMin: -new Date().getTimezoneOffset(),
      plannedDurationMs: orphan.plan.totalPlannedDurationMs,
      effectiveActiveMs: orphan.effectiveActiveMs,
      totalPausedMs: orphan.totalPausedMs,
      completedBlocks: 0,
      totalBlocks: orphan.plan.totalBlocks,
      completedSets: 0,
      totalSets: orphan.plan.totalWorkSets,
      status: 'PARTIAL',
    });
    get().refreshAll();
    return saved;
  },

  discardOrphanedCheckpoint: () => {
    kvStore.remove(KV_KEYS.ACTIVE_WORKOUT_CHECKPOINT);
    endWorkoutLiveStatus();
    set({ orphanedCheckpoint: null });
  },

  discardActiveWorkout: () => {
    kvStore.remove(KV_KEYS.ACTIVE_WORKOUT_CHECKPOINT);
    void clearWorkoutBackgroundNotifications();
    endWorkoutLiveStatus();
    // Without this the app kept treating the discarded workout as running (Focus refused to start).
    set({ activePlan: null, resumingCheckpoint: null, orphanedCheckpoint: null });
    void get().reconcileNotificationsNow();
  },

  finalizeWorkoutSession: (params) => {
    kvStore.remove(KV_KEYS.ACTIVE_WORKOUT_CHECKPOINT);
    void clearWorkoutBackgroundNotifications();
    endWorkoutLiveStatus();
    const { settings } = get();

    const session = recordWorkoutSession({
      id: params.sessionId,
      workoutId: params.plan.workoutId,
      isQuickTimer: params.plan.isQuickTimer,
      quickTimerMode: params.plan.quickTimerMode,
      workoutNameSnapshot: params.plan.workoutName,
      categorySnapshot: params.plan.category,
      structureSnapshotJson: JSON.stringify(
        params.plan.steps.map((s) => ({
          phase: s.phase,
          title: s.title,
          dur: s.baseDurationMs + s.adjustedDeltaMs,
        })),
      ),
      logicalDate: params.logicalDate,
      startedAt: params.startedAtIso,
      endedAt: new Date().toISOString(),
      timezoneOffsetMin: -new Date().getTimezoneOffset(),
      plannedDurationMs: params.plan.totalPlannedDurationMs,
      effectiveActiveMs: params.effectiveActiveMs,
      totalPausedMs: params.totalPausedMs,
      completedBlocks: params.completedBlocks,
      totalBlocks: params.plan.totalBlocks,
      completedSets: params.completedSets,
      totalSets: params.plan.totalWorkSets,
      status: params.status,
    });
    linkHydrationLogsToSession(pendingSessionWater.get(session.id) ?? [], session.id);
    pendingSessionWater.delete(session.id);

    const suggestedBonusMl = calculateWorkoutHydrationBonusMl(
      params.effectiveActiveMs,
      settings.sweatRateMlPerHour,
    );

    if (settings.postWorkoutBonusMode === 'AUTO' && suggestedBonusMl > 0) {
      addWorkoutHydrationBonusForDate(params.logicalDate, suggestedBonusMl);
    }

    set({ activePlan: null, resumingCheckpoint: null, orphanedCheckpoint: null });
    get().refreshAll();
    void get().reconcileNotificationsNow();

    return { session, suggestedBonusMl };
  },

  clearHistoryOnly: async () => {
    clearHistorySelective();
    get().refreshAll();
    await get().reconcileNotificationsNow();
  },

  factoryResetAll: async () => {
    performFactoryReset(get().effectiveLocale);
    await clearWorkoutBackgroundNotifications();
    endWorkoutLiveStatus();
    get().refreshAll();
    await get().reconcileNotificationsNow();
  },
}));
