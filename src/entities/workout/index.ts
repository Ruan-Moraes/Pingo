import type {
  AppSettings,
  BlockEndBehavior,
  SoundPackId,
} from '@/entities/app-settings';
import { getDb, type SqlDatabasePort } from '@/shared/db/client';
import { generateId } from '@/shared/lib/id';
import { DEFAULT_TIMER_PHASE_COLORS } from '@/shared/theme/tokens';

export type WorkoutCategory =
  | 'HIIT'
  | 'TABATA'
  | 'CALISTHENICS'
  | 'STRENGTH'
  | 'RUNNING'
  | 'JUMP_ROPE'
  | 'STRETCHING'
  | 'FUNCTIONAL'
  | 'OTHER';

export type BlockMode = 'CONTINUOUS' | 'INTERVAL' | 'CIRCUIT';
export type QuickTimerMode = 'INTERVAL' | 'TABATA' | 'EMOM' | 'AMRAP' | 'STOPWATCH';
export type TimerPhase = 'PREP' | 'WORK' | 'REST' | 'TRANSITION';

export interface StyleBehaviorOverrides {
  prepColorHex?: string | null;
  workColorHex?: string | null;
  restColorHex?: string | null;
  transitionColorHex?: string | null;
  doneColorHex?: string | null;
  soundPackId?: SoundPackId | null;
  vibrationEnabled?: boolean | null;
  ttsEnabled?: boolean | null;
  keepAwakeEnabled?: boolean | null;
  countdownSeconds?: 0 | 3 | 5 | 10 | null;
  blockEndBehavior?: BlockEndBehavior | null;
}

export interface WorkoutBlockExercise {
  id: string;
  setOrder: number;
  exerciseName: string;
  customWorkDurationMs?: number | null;
}

export interface WorkoutBlock {
  id: string;
  sortOrder: number;
  name: string;
  blockMode: BlockMode;
  prepDurationMs: number;
  workDurationMs: number;
  restDurationMs: number;
  setsCount: number;
  cyclesCount: number;
  cycleRestDurationMs: number;
  blockRestDurationMs: number;
  exercises: WorkoutBlockExercise[];
  overrides?: StyleBehaviorOverrides | null;
}

export interface Workout {
  id: string;
  name: string;
  category: WorkoutCategory;
  notes: string | null;
  isFavorite: boolean;
  isTemplate: boolean;
  sortOrder: number;
  cachedTotalDurationMs: number;
  overrides: StyleBehaviorOverrides | null;
  blocks: WorkoutBlock[];
  createdAt: string;
  updatedAt: string;
}

export interface EffectiveStepConfig {
  prepColorHex: string;
  workColorHex: string;
  restColorHex: string;
  transitionColorHex: string;
  doneColorHex: string;
  soundPackId: SoundPackId;
  vibrationEnabled: boolean;
  ttsEnabled: boolean;
  keepAwakeEnabled: boolean;
  countdownSeconds: 0 | 3 | 5 | 10;
  blockEndBehavior: BlockEndBehavior;
}

export interface CompiledTimelineStep {
  index: number;
  phase: TimerPhase;
  title: string;
  blockIndex: number;
  blockCount: number;
  blockName: string;
  cycleIndex: number;
  cycleCount: number;
  setIndex: number;
  setCount: number;
  baseDurationMs: number;
  adjustedDeltaMs: number;
  startOffsetMs: number;
  endOffsetMs: number;
  isLastStepOfBlock: boolean;
  effectiveConfig: EffectiveStepConfig;
}

export interface CompiledWorkoutPlan {
  workoutId: string | null;
  workoutName: string;
  category: WorkoutCategory;
  isQuickTimer: boolean;
  quickTimerMode: QuickTimerMode | null;
  isStopwatch: boolean;
  steps: CompiledTimelineStep[];
  totalPlannedDurationMs: number;
  totalBlocks: number;
  totalWorkSets: number;
}

/**
 * Resolves cascade inheritance (`RN-007`): `Block ?? Workout ?? Global`.
 */
export function resolveEffectiveStepConfig(
  globalSettings: Pick<
    AppSettings,
    | 'timerPrepHex'
    | 'timerWorkHex'
    | 'timerRestHex'
    | 'timerTransitionHex'
    | 'timerDoneHex'
    | 'soundPackId'
    | 'vibrationEnabled'
    | 'ttsEnabled'
    | 'keepAwakeEnabled'
    | 'countdownSeconds'
    | 'blockEndBehavior'
  >,
  workoutOverrides?: StyleBehaviorOverrides | null,
  blockOverrides?: StyleBehaviorOverrides | null,
): EffectiveStepConfig {
  return {
    prepColorHex:
      blockOverrides?.prepColorHex ??
      workoutOverrides?.prepColorHex ??
      globalSettings.timerPrepHex ??
      DEFAULT_TIMER_PHASE_COLORS.prep,
    workColorHex:
      blockOverrides?.workColorHex ??
      workoutOverrides?.workColorHex ??
      globalSettings.timerWorkHex ??
      DEFAULT_TIMER_PHASE_COLORS.work,
    restColorHex:
      blockOverrides?.restColorHex ??
      workoutOverrides?.restColorHex ??
      globalSettings.timerRestHex ??
      DEFAULT_TIMER_PHASE_COLORS.rest,
    transitionColorHex:
      blockOverrides?.transitionColorHex ??
      workoutOverrides?.transitionColorHex ??
      globalSettings.timerTransitionHex ??
      DEFAULT_TIMER_PHASE_COLORS.transition,
    doneColorHex:
      blockOverrides?.doneColorHex ??
      workoutOverrides?.doneColorHex ??
      globalSettings.timerDoneHex ??
      DEFAULT_TIMER_PHASE_COLORS.done,
    soundPackId:
      blockOverrides?.soundPackId ??
      workoutOverrides?.soundPackId ??
      globalSettings.soundPackId,
    vibrationEnabled:
      blockOverrides?.vibrationEnabled ??
      workoutOverrides?.vibrationEnabled ??
      globalSettings.vibrationEnabled,
    ttsEnabled:
      blockOverrides?.ttsEnabled ??
      workoutOverrides?.ttsEnabled ??
      globalSettings.ttsEnabled,
    keepAwakeEnabled:
      blockOverrides?.keepAwakeEnabled ??
      workoutOverrides?.keepAwakeEnabled ??
      globalSettings.keepAwakeEnabled,
    countdownSeconds:
      blockOverrides?.countdownSeconds ??
      workoutOverrides?.countdownSeconds ??
      globalSettings.countdownSeconds,
    blockEndBehavior:
      blockOverrides?.blockEndBehavior ??
      workoutOverrides?.blockEndBehavior ??
      globalSettings.blockEndBehavior,
  };
}

export function calculateBlocksTotalDurationMs(blocks: WorkoutBlock[]): number {
  let total = 0;
  blocks.forEach((b, bIdx) => {
    const sets = b.blockMode === 'CONTINUOUS' ? 1 : Math.max(1, b.setsCount);
    const cycles = b.blockMode === 'CONTINUOUS' ? 1 : Math.max(1, b.cyclesCount);
    let singleCycleWorkMs = 0;
    for (let s = 0; s < sets; s++) {
      const ex = b.blockMode === 'CIRCUIT' ? b.exercises[s] : undefined;
      singleCycleWorkMs += Math.max(1_000, ex?.customWorkDurationMs ?? b.workDurationMs);
    }
    const singleCycleRestMs =
      b.blockMode === 'CONTINUOUS' ? 0 : Math.max(0, sets - 1) * Math.max(0, b.restDurationMs);
    const cyclesTotal =
      cycles * (singleCycleWorkMs + singleCycleRestMs) +
      Math.max(0, cycles - 1) * Math.max(0, b.cycleRestDurationMs);
    const transitionAfter =
      bIdx < blocks.length - 1 ? Math.max(0, b.blockRestDurationMs) : 0;
    total += Math.max(0, b.prepDurationMs) + cyclesTotal + transitionAfter;
  });
  return total;
}

export function recalculateTimelineOffsets(steps: CompiledTimelineStep[]): number {
  let cursor = 0;
  for (let i = 0; i < steps.length; i++) {
    const step = steps[i]!;
    step.index = i;
    const effectiveDur = Math.max(1_000, step.baseDurationMs + step.adjustedDeltaMs);
    step.startOffsetMs = cursor;
    step.endOffsetMs = cursor + effectiveDur;
    cursor = step.endOffsetMs;
  }
  return cursor;
}

/**
 * Compiles a compound hierarchical Workout into a flat `O(1)` lookup timeline (`RN-005`).
 */
export function compileWorkoutTimeline(
  workout: Pick<Workout, 'id' | 'name' | 'category' | 'blocks' | 'overrides'>,
  globalSettings: AppSettings,
  labels?: { prep?: string; rest?: string; transition?: string },
): CompiledWorkoutPlan {
  const steps: CompiledTimelineStep[] = [];
  const blockCount = Math.max(1, workout.blocks.length);
  let totalWorkSets = 0;

  workout.blocks.forEach((block, bIdx) => {
    const cfg = resolveEffectiveStepConfig(globalSettings, workout.overrides, block.overrides);
    const sets = block.blockMode === 'CONTINUOUS' ? 1 : Math.max(1, block.setsCount);
    const cycles = block.blockMode === 'CONTINUOUS' ? 1 : Math.max(1, block.cyclesCount);
    const blockStartStepIdx = steps.length;

    if (block.prepDurationMs > 0) {
      const firstExName =
        block.blockMode === 'CIRCUIT' && block.exercises[0]?.exerciseName
          ? block.exercises[0].exerciseName
          : block.name;
      steps.push({
        index: steps.length,
        phase: 'PREP',
        title: firstExName,
        blockIndex: bIdx,
        blockCount,
        blockName: block.name,
        cycleIndex: 0,
        cycleCount: cycles,
        setIndex: 0,
        setCount: sets,
        baseDurationMs: block.prepDurationMs,
        adjustedDeltaMs: 0,
        startOffsetMs: 0,
        endOffsetMs: 0,
        isLastStepOfBlock: false,
        effectiveConfig: cfg,
      });
    }

    for (let c = 0; c < cycles; c++) {
      for (let s = 0; s < sets; s++) {
        const ex = block.blockMode === 'CIRCUIT' ? block.exercises[s] : undefined;
        const workTitle = ex?.exerciseName?.trim() ? ex.exerciseName : block.name;
        const workMs = Math.max(1_000, ex?.customWorkDurationMs ?? block.workDurationMs);

        totalWorkSets += 1;
        steps.push({
          index: steps.length,
          phase: 'WORK',
          title: workTitle,
          blockIndex: bIdx,
          blockCount,
          blockName: block.name,
          cycleIndex: c,
          cycleCount: cycles,
          setIndex: s,
          setCount: sets,
          baseDurationMs: workMs,
          adjustedDeltaMs: 0,
          startOffsetMs: 0,
          endOffsetMs: 0,
          isLastStepOfBlock: false,
          effectiveConfig: cfg,
        });

        const isLastSetInCycle = s === sets - 1;
        if (!isLastSetInCycle && block.restDurationMs > 0 && block.blockMode !== 'CONTINUOUS') {
          steps.push({
            index: steps.length,
            phase: 'REST',
            title: labels?.rest ?? 'Descanso',
            blockIndex: bIdx,
            blockCount,
            blockName: block.name,
            cycleIndex: c,
            cycleCount: cycles,
            setIndex: s,
            setCount: sets,
            baseDurationMs: block.restDurationMs,
            adjustedDeltaMs: 0,
            startOffsetMs: 0,
            endOffsetMs: 0,
            isLastStepOfBlock: false,
            effectiveConfig: cfg,
          });
        }
      }

      const isLastCycleInBlock = c === cycles - 1;
      if (!isLastCycleInBlock && block.cycleRestDurationMs > 0) {
        steps.push({
          index: steps.length,
          phase: 'REST',
          title: labels?.rest ?? 'Descanso entre Ciclos',
          blockIndex: bIdx,
          blockCount,
          blockName: block.name,
          cycleIndex: c,
          cycleCount: cycles,
          setIndex: sets - 1,
          setCount: sets,
          baseDurationMs: block.cycleRestDurationMs,
          adjustedDeltaMs: 0,
          startOffsetMs: 0,
          endOffsetMs: 0,
          isLastStepOfBlock: false,
          effectiveConfig: cfg,
        });
      }
    }

    if (steps.length > blockStartStepIdx) {
      steps[steps.length - 1]!.isLastStepOfBlock = true;
    }

    const isLastBlock = bIdx === workout.blocks.length - 1;
    if (!isLastBlock && block.blockRestDurationMs > 0) {
      const nextBlock = workout.blocks[bIdx + 1];
      steps.push({
        index: steps.length,
        phase: 'TRANSITION',
        title: nextBlock?.name ?? labels?.transition ?? 'Transição',
        blockIndex: bIdx,
        blockCount,
        blockName: block.name,
        cycleIndex: cycles - 1,
        cycleCount: cycles,
        setIndex: sets - 1,
        setCount: sets,
        baseDurationMs: block.blockRestDurationMs,
        adjustedDeltaMs: 0,
        startOffsetMs: 0,
        endOffsetMs: 0,
        isLastStepOfBlock: false,
        effectiveConfig: cfg,
      });
    }
  });

  const totalPlannedDurationMs = recalculateTimelineOffsets(steps);

  return {
    workoutId: workout.id,
    workoutName: workout.name,
    category: workout.category,
    isQuickTimer: false,
    quickTimerMode: null,
    isStopwatch: false,
    steps,
    totalPlannedDurationMs,
    totalBlocks: blockCount,
    totalWorkSets: Math.max(1, totalWorkSets),
  };
}

export interface QuickTimerParams {
  mode: QuickTimerMode;
  title: string;
  prepSeconds: number;
  workSeconds: number;
  restSeconds: number;
  setsCount: number;
  cyclesCount?: number;
  /** Short label shown as the step title in the player (e.g. "Intervalado"); `title` stays the session name. */
  blockTitle?: string;
}

export function compileQuickTimerPlan(
  params: QuickTimerParams,
  globalSettings: AppSettings,
): CompiledWorkoutPlan {
  if (params.mode === 'STOPWATCH') {
    const cfg = resolveEffectiveStepConfig(globalSettings, null, null);
    const steps: CompiledTimelineStep[] = [];
    if (params.prepSeconds > 0) {
      steps.push({
        index: 0,
        phase: 'PREP',
        title: params.title,
        blockIndex: 0,
        blockCount: 1,
        blockName: params.title,
        cycleIndex: 0,
        cycleCount: 1,
        setIndex: 0,
        setCount: 1,
        baseDurationMs: params.prepSeconds * 1000,
        adjustedDeltaMs: 0,
        startOffsetMs: 0,
        endOffsetMs: params.prepSeconds * 1000,
        isLastStepOfBlock: false,
        effectiveConfig: cfg,
      });
    }
    const startOff = params.prepSeconds * 1000;
    const maxStopwatchMs = 24 * 3_600_000;
    steps.push({
      index: steps.length,
      phase: 'WORK',
      title: params.title,
      blockIndex: 0,
      blockCount: 1,
      blockName: params.title,
      cycleIndex: 0,
      cycleCount: 1,
      setIndex: 0,
      setCount: 1,
      baseDurationMs: maxStopwatchMs,
      adjustedDeltaMs: 0,
      startOffsetMs: startOff,
      endOffsetMs: startOff + maxStopwatchMs,
      isLastStepOfBlock: true,
      effectiveConfig: cfg,
    });
    return {
      workoutId: null,
      workoutName: params.title,
      category: 'OTHER',
      isQuickTimer: true,
      quickTimerMode: 'STOPWATCH',
      isStopwatch: true,
      steps,
      totalPlannedDurationMs: 0,
      totalBlocks: 1,
      totalWorkSets: 1,
    };
  }

  let block: WorkoutBlock;
  if (params.mode === 'TABATA') {
    block = {
      id: generateId('qblk'),
      sortOrder: 0,
      name: params.blockTitle || params.title || 'Tabata',
      blockMode: 'INTERVAL',
      prepDurationMs: Math.max(0, params.prepSeconds) * 1000,
      workDurationMs: Math.max(1, params.workSeconds || 20) * 1000,
      restDurationMs: Math.max(0, params.restSeconds ?? 10) * 1000,
      setsCount: Math.max(1, params.setsCount || 8),
      cyclesCount: Math.max(1, params.cyclesCount || 1),
      cycleRestDurationMs: 60_000,
      blockRestDurationMs: 0,
      exercises: [],
    };
  } else if (params.mode === 'EMOM') {
    block = {
      id: generateId('qblk'),
      sortOrder: 0,
      name: params.blockTitle || params.title || 'EMOM',
      blockMode: 'INTERVAL',
      prepDurationMs: Math.max(0, params.prepSeconds) * 1000,
      workDurationMs: Math.max(5, params.workSeconds || 60) * 1000,
      restDurationMs: 0,
      setsCount: Math.max(1, params.setsCount || 10),
      cyclesCount: 1,
      cycleRestDurationMs: 0,
      blockRestDurationMs: 0,
      exercises: [],
    };
  } else if (params.mode === 'AMRAP') {
    block = {
      id: generateId('qblk'),
      sortOrder: 0,
      name: params.blockTitle || params.title || 'AMRAP',
      blockMode: 'CONTINUOUS',
      prepDurationMs: Math.max(0, params.prepSeconds) * 1000,
      workDurationMs: Math.max(10, params.workSeconds || 720) * 1000,
      restDurationMs: 0,
      setsCount: 1,
      cyclesCount: 1,
      cycleRestDurationMs: 0,
      blockRestDurationMs: 0,
      exercises: [],
    };
  } else {
    block = {
      id: generateId('qblk'),
      sortOrder: 0,
      name: params.blockTitle || params.title || 'Interval',
      blockMode: 'INTERVAL',
      prepDurationMs: Math.max(0, params.prepSeconds) * 1000,
      workDurationMs: Math.max(1, params.workSeconds || 30) * 1000,
      restDurationMs: Math.max(0, params.restSeconds ?? 15) * 1000,
      setsCount: Math.max(1, params.setsCount || 6),
      cyclesCount: Math.max(1, params.cyclesCount || 1),
      cycleRestDurationMs: 30_000,
      blockRestDurationMs: 0,
      exercises: [],
    };
  }

  const compiled = compileWorkoutTimeline(
    {
      id: '',
      name: params.title || block.name,
      category: params.mode === 'TABATA' ? 'TABATA' : 'HIIT',
      blocks: [block],
      overrides: null,
    },
    globalSettings,
  );

  return {
    ...compiled,
    workoutId: null,
    isQuickTimer: true,
    quickTimerMode: params.mode,
  };
}

// ============================================================================
// SQLite Repository Functions
// ============================================================================

function parseOverrides(raw: string | null | undefined): StyleBehaviorOverrides | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StyleBehaviorOverrides;
  } catch {
    return null;
  }
}

export function getActiveWorkouts(db: SqlDatabasePort = getDb()): Workout[] {
  const workoutRows = db.getAllSync<Record<string, unknown>>(
    `SELECT * FROM workouts
     WHERE deleted_at IS NULL
     ORDER BY sort_order ASC, created_at DESC, id ASC;`,
  );

  if (workoutRows.length === 0) return [];

  const allBlocks = db.getAllSync<Record<string, unknown>>(
    'SELECT * FROM workout_blocks ORDER BY sort_order ASC;',
  );
  const allExercises = db.getAllSync<Record<string, unknown>>(
    'SELECT * FROM workout_block_exercises ORDER BY set_order ASC;',
  );

  const exercisesByBlock = new Map<string, WorkoutBlockExercise[]>();
  for (const ex of allExercises) {
    const bId = String(ex.block_id);
    const list = exercisesByBlock.get(bId) ?? [];
    list.push({
      id: String(ex.id),
      setOrder: Number(ex.set_order ?? 0),
      exerciseName: String(ex.exercise_name),
      customWorkDurationMs:
        ex.custom_work_duration_ms != null ? Number(ex.custom_work_duration_ms) : null,
    });
    exercisesByBlock.set(bId, list);
  }

  const blocksByWorkout = new Map<string, WorkoutBlock[]>();
  for (const b of allBlocks) {
    const wId = String(b.workout_id);
    const bId = String(b.id);
    const list = blocksByWorkout.get(wId) ?? [];
    list.push({
      id: bId,
      sortOrder: Number(b.sort_order ?? 0),
      name: String(b.name),
      blockMode: (b.block_mode as BlockMode) ?? 'INTERVAL',
      prepDurationMs: Number(b.prep_duration_ms ?? 0),
      workDurationMs: Number(b.work_duration_ms ?? 30_000),
      restDurationMs: Number(b.rest_duration_ms ?? 0),
      setsCount: Number(b.sets_count ?? 1),
      cyclesCount: Number(b.cycles_count ?? 1),
      cycleRestDurationMs: Number(b.cycle_rest_duration_ms ?? 0),
      blockRestDurationMs: Number(b.block_rest_duration_ms ?? 0),
      exercises: exercisesByBlock.get(bId) ?? [],
      overrides: parseOverrides(b.overrides_json as string | null),
    });
    blocksByWorkout.set(wId, list);
  }

  return workoutRows.map((w) => {
    const wId = String(w.id);
    const blocks = blocksByWorkout.get(wId) ?? [];
    return {
      id: wId,
      name: String(w.name),
      category: (w.category as WorkoutCategory) ?? 'HIIT',
      notes: (w.notes as string | null) ?? null,
      isFavorite: Boolean(w.is_favorite),
      isTemplate: Boolean(w.is_template),
      sortOrder: Number(w.sort_order ?? 0),
      cachedTotalDurationMs: Number(
        w.cached_total_duration_ms ?? calculateBlocksTotalDurationMs(blocks),
      ),
      overrides: parseOverrides(w.overrides_json as string | null),
      blocks,
      createdAt: String(w.created_at),
      updatedAt: String(w.updated_at),
    };
  });
}

export function getWorkoutById(id: string, db: SqlDatabasePort = getDb()): Workout | null {
  return getActiveWorkouts(db).find((w) => w.id === id) ?? null;
}

export interface UpsertWorkoutInput {
  id?: string;
  name: string;
  category: WorkoutCategory;
  notes?: string | null;
  isFavorite?: boolean;
  overrides?: StyleBehaviorOverrides | null;
  blocks: Omit<WorkoutBlock, 'id' | 'sortOrder'>[];
}

export function upsertWorkout(
  input: UpsertWorkoutInput,
  db: SqlDatabasePort = getDb(),
): Workout {
  const cleanName = input.name.trim().slice(0, 80) || 'Treino';
  const nowIso = new Date().toISOString();
  const normalizedBlocks: WorkoutBlock[] = (
    input.blocks.length > 0
      ? input.blocks
      : [
          {
            name: cleanName,
            blockMode: 'INTERVAL' as BlockMode,
            prepDurationMs: 10_000,
            workDurationMs: 30_000,
            restDurationMs: 15_000,
            setsCount: 4,
            cyclesCount: 1,
            cycleRestDurationMs: 0,
            blockRestDurationMs: 0,
            exercises: [],
          },
        ]
  ).map((b, idx) => ({
    ...b,
    id: generateId('blk'),
    sortOrder: idx,
  }));

  const totalMs = calculateBlocksTotalDurationMs(normalizedBlocks);

  return db.withTransactionSync(() => {
    let workoutId = input.id;

    if (workoutId) {
      db.runSync(
        `UPDATE workouts
         SET name = ?, category = ?, notes = ?, is_template = 0,
             cached_total_duration_ms = ?, overrides_json = ?, updated_at = ?
         WHERE id = ?;`,
        [
          cleanName,
          input.category,
          input.notes ?? null,
          totalMs,
          input.overrides ? JSON.stringify(input.overrides) : null,
          nowIso,
          workoutId,
        ],
      );
      db.runSync('DELETE FROM workout_blocks WHERE workout_id = ?;', [workoutId]);
    } else {
      workoutId = generateId('wrk');
      const maxRow = db.getFirstSync<{ maxOrd: number | null }>(
        'SELECT MAX(sort_order) AS maxOrd FROM workouts WHERE deleted_at IS NULL;',
      );
      const sortOrder = (maxRow?.maxOrd ?? -1) + 1;
      db.runSync(
        `INSERT INTO workouts
         (id, name, category, notes, is_favorite, is_template, sort_order, cached_total_duration_ms, overrides_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?);`,
        [
          workoutId,
          cleanName,
          input.category,
          input.notes ?? null,
          input.isFavorite ? 1 : 0,
          sortOrder,
          totalMs,
          input.overrides ? JSON.stringify(input.overrides) : null,
          nowIso,
          nowIso,
        ],
      );
    }

    normalizedBlocks.forEach((b, bIdx) => {
      db.runSync(
        `INSERT INTO workout_blocks
         (id, workout_id, sort_order, name, block_mode, prep_duration_ms, work_duration_ms,
          rest_duration_ms, sets_count, cycles_count, cycle_rest_duration_ms, block_rest_duration_ms, overrides_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          b.id,
          workoutId!,
          bIdx,
          b.name.trim() || `Bloco ${bIdx + 1}`,
          b.blockMode,
          Math.max(0, b.prepDurationMs),
          Math.max(1_000, b.workDurationMs),
          Math.max(0, b.restDurationMs),
          Math.max(1, b.setsCount),
          Math.max(1, b.cyclesCount),
          Math.max(0, b.cycleRestDurationMs),
          bIdx < normalizedBlocks.length - 1 ? Math.max(0, b.blockRestDurationMs) : 0,
          b.overrides ? JSON.stringify(b.overrides) : null,
        ],
      );

      if (b.blockMode === 'CIRCUIT') {
        b.exercises.forEach((ex, exIdx) => {
          db.runSync(
            `INSERT INTO workout_block_exercises
             (id, block_id, set_order, exercise_name, custom_work_duration_ms)
             VALUES (?, ?, ?, ?, ?);`,
            [
              generateId('bex'),
              b.id,
              exIdx,
              ex.exerciseName.trim() || `Exercício ${exIdx + 1}`,
              ex.customWorkDurationMs ?? null,
            ],
          );
        });
      }
    });

    return getWorkoutById(workoutId!, db)!;
  });
}

export function duplicateWorkout(
  workoutId: string,
  copySuffix = '(Cópia)',
  db: SqlDatabasePort = getDb(),
): Workout | null {
  const source = getWorkoutById(workoutId, db);
  if (!source) return null;

  return upsertWorkout(
    {
      name: `${source.name} ${copySuffix}`.slice(0, 80),
      category: source.category,
      notes: source.notes,
      isFavorite: source.isFavorite,
      overrides: source.overrides,
      blocks: source.blocks.map((b) => ({
        name: b.name,
        blockMode: b.blockMode,
        prepDurationMs: b.prepDurationMs,
        workDurationMs: b.workDurationMs,
        restDurationMs: b.restDurationMs,
        setsCount: b.setsCount,
        cyclesCount: b.cyclesCount,
        cycleRestDurationMs: b.cycleRestDurationMs,
        blockRestDurationMs: b.blockRestDurationMs,
        exercises: b.exercises.map((e) => ({ ...e })),
        overrides: b.overrides,
      })),
    },
    db,
  );
}

export function toggleWorkoutFavorite(id: string, db: SqlDatabasePort = getDb()): void {
  db.runSync(
    'UPDATE workouts SET is_favorite = CASE WHEN is_favorite = 1 THEN 0 ELSE 1 END, updated_at = ? WHERE id = ?;',
    [new Date().toISOString(), id],
  );
}

export function reorderWorkouts(orderedIds: string[], db: SqlDatabasePort = getDb()): void {
  db.withTransactionSync(() => {
    orderedIds.forEach((id, idx) => {
      db.runSync('UPDATE workouts SET sort_order = ? WHERE id = ?;', [idx, id]);
    });
  });
}

/**
 * Deletes a workout while preserving historical sessions (`RN-021`, `CC-013`).
 */
export function deleteWorkoutSafe(id: string, db: SqlDatabasePort = getDb()): void {
  db.withTransactionSync(() => {
    const historyCountRow = db.getFirstSync<{ cnt: number }>(
      'SELECT COUNT(*) AS cnt FROM workout_sessions WHERE workout_id = ?;',
      [id],
    );
    if ((historyCountRow?.cnt ?? 0) > 0) {
      db.runSync('UPDATE workouts SET deleted_at = ?, is_favorite = 0 WHERE id = ?;', [
        new Date().toISOString(),
        id,
      ]);
    } else {
      db.runSync('DELETE FROM workouts WHERE id = ?;', [id]);
    }
  });
}
