import {
  recalculateTimelineOffsets,
  type CompiledTimelineStep,
  type CompiledWorkoutPlan,
} from '@/entities/workout';
import { systemClock, type ClockPort } from '@/shared/lib/clock';
import { generateId } from '@/shared/lib/id';

export type EngineRunState =
  | 'IDLE'
  | 'RUNNING'
  | 'PAUSED'
  | 'WAITING_BLOCK_CONFIRM'
  | 'COMPLETED';

export type EngineTransitionEvent =
  | { type: 'STEP_ENTERED'; step: CompiledTimelineStep; nextStep: CompiledTimelineStep | null }
  | { type: 'SECOND_WARNING'; secondsRemaining: number; step: CompiledTimelineStep }
  | { type: 'COUNTDOWN_TICK'; secondsRemaining: number; step: CompiledTimelineStep }
  | { type: 'HALFWAY_REACHED'; step: CompiledTimelineStep }
  | { type: 'BLOCK_WAITING_CONFIRM'; completedBlockIndex: number; nextStep: CompiledTimelineStep }
  | { type: 'SESSION_COMPLETED' };

export interface ActiveWorkoutCheckpoint {
  sessionId: string;
  plan: CompiledWorkoutPlan;
  logicalDate: string;
  startedAtIso: string;
  startedAtWallMs: number;
  lastCheckpointWallMs: number;
  accumulatedTimelineElapsedMs: number;
  effectiveActiveMs: number;
  totalPausedMs: number;
  wasRunning: boolean;
  currentStepIndex: number;
  waterConsumedDuringSessionMl: number;
}

export interface TimerSnapshot {
  sessionId: string;
  state: EngineRunState;
  plan: CompiledWorkoutPlan;
  currentStep: CompiledTimelineStep;
  nextStep: CompiledTimelineStep | null;
  currentStepIndex: number;
  stepElapsedMs: number;
  stepRemainingMs: number;
  stepTotalDurationMs: number;
  stepProgress: number;
  totalTimelineElapsedMs: number;
  totalRemainingMs: number;
  totalProgress: number;
  effectiveActiveMs: number;
  totalPausedMs: number;
  completedBlocksCount: number;
  completedWorkSetsCount: number;
  startedAtIso: string;
  logicalDate: string;
  waterConsumedDuringSessionMl: number;
}

/**
 * Deterministic Timestamp-Based Workout Timer Engine (`RF-TRN-007`..`010`, `RN-006`, `RNF-005`).
 *
 * Zero reliance on naive `remaining -= 1000` counters:
 * Every tick computes exact deltas from `ClockPort.monotonicNow()` and reconciles across backgrounding!
 */
export class WorkoutTimerEngine {
  private clock: ClockPort;
  private sessionId = '';
  private plan: CompiledWorkoutPlan | null = null;
  private state: EngineRunState = 'IDLE';
  private logicalDate = '';
  private startedAtIso = '';
  private startedAtWallMs = 0;

  private lastTickMonoMs = 0;
  private lastTickWallMs = 0;
  private timelineElapsedMs = 0;
  private effectiveActiveMs = 0;
  private totalPausedMs = 0;
  private pauseStartedMonoMs: number | null = null;
  private currentStepIndex = 0;
  private waterConsumedDuringSessionMl = 0;

  // Deduplication sets so each voice/beep cue fires at most once per step instance
  private firedCues = new Set<string>();
  private stepInstanceCounter = 0;

  constructor(clock: ClockPort = systemClock) {
    this.clock = clock;
  }

  start(plan: CompiledWorkoutPlan, logicalDate: string, sessionId?: string): EngineTransitionEvent[] {
    // Deep clone steps so runtime `+10s/-10s` adjustments never mutate cached templates
    const clonedPlan: CompiledWorkoutPlan = {
      ...plan,
      steps: plan.steps.map((s) => ({ ...s, effectiveConfig: { ...s.effectiveConfig } })),
    };
    clonedPlan.totalPlannedDurationMs = recalculateTimelineOffsets(clonedPlan.steps);

    this.sessionId = sessionId ?? generateId('wsess');
    this.plan = clonedPlan;
    this.logicalDate = logicalDate;
    this.startedAtWallMs = this.clock.wallNow();
    this.startedAtIso = new Date(this.startedAtWallMs).toISOString();
    this.lastTickMonoMs = this.clock.monotonicNow();
    this.lastTickWallMs = this.startedAtWallMs;
    this.timelineElapsedMs = 0;
    this.effectiveActiveMs = 0;
    this.totalPausedMs = 0;
    this.pauseStartedMonoMs = null;
    this.currentStepIndex = 0;
    this.waterConsumedDuringSessionMl = 0;
    this.firedCues.clear();
    this.stepInstanceCounter = 1;
    this.state = 'RUNNING';

    const firstStep = clonedPlan.steps[0]!;
    const secondStep = clonedPlan.steps[1] ?? null;
    return [{ type: 'STEP_ENTERED', step: firstStep, nextStep: secondStep }];
  }

  restoreFromCheckpoint(
    checkpoint: ActiveWorkoutCheckpoint,
    resumeRunning = false,
  ): EngineTransitionEvent[] {
    this.sessionId = checkpoint.sessionId;
    this.plan = {
      ...checkpoint.plan,
      steps: checkpoint.plan.steps.map((s) => ({ ...s, effectiveConfig: { ...s.effectiveConfig } })),
    };
    this.logicalDate = checkpoint.logicalDate;
    this.startedAtIso = checkpoint.startedAtIso;
    this.startedAtWallMs = checkpoint.startedAtWallMs;
    this.timelineElapsedMs = checkpoint.accumulatedTimelineElapsedMs;
    this.effectiveActiveMs = checkpoint.effectiveActiveMs;
    this.totalPausedMs = checkpoint.totalPausedMs;
    this.currentStepIndex = checkpoint.currentStepIndex;
    this.waterConsumedDuringSessionMl = checkpoint.waterConsumedDuringSessionMl;
    this.firedCues.clear();
    this.stepInstanceCounter += 1;

    const nowMono = this.clock.monotonicNow();
    const nowWall = this.clock.wallNow();
    this.lastTickWallMs = nowWall;

    // Reconcile elapsed wall time if the workout was running when backgrounded/killed (`CC-001`).
    // The gap is replayed through `tick` so a manual-confirm block gate crossed while away stops the
    // timeline there, exactly as it would have on screen.
    if (checkpoint.wasRunning && resumeRunning) {
      const wallDelta = nowWall - checkpoint.lastCheckpointWallMs;
      // Guard against negative manual clock jump (`CC-007`)
      const applied = wallDelta > 0 && wallDelta < 12 * 3_600_000 ? wallDelta : 0;
      this.state = 'RUNNING';
      this.currentStepIndex = this.findStepIndexForOffset(this.timelineElapsedMs);
      this.lastTickMonoMs = nowMono - applied;
      return this.tick([]);
    }

    this.state = 'PAUSED';
    this.pauseStartedMonoMs = nowMono;
    this.lastTickMonoMs = nowMono;
    return [];
  }

  /**
   * Advances engine to the current `ClockPort.monotonicNow()` and emits deterministic audio/UI events.
   */
  tick(warnMarksSec: number[] = [30, 10]): EngineTransitionEvent[] {
    if (!this.plan || this.state !== 'RUNNING') return [];

    const nowMono = this.clock.monotonicNow();
    const nowWall = this.clock.wallNow();
    const rawMonoDelta = Math.max(0, nowMono - this.lastTickMonoMs);
    this.lastTickMonoMs = nowMono;
    this.lastTickWallMs = nowWall;

    if (rawMonoDelta === 0) return [];

    const events: EngineTransitionEvent[] = [];
    const prevElapsed = this.timelineElapsedMs;
    const targetElapsed = prevElapsed + rawMonoDelta;

    // Manual block confirmation gate (`RF-TRN-011`). After a long gap (app suspended, phone asleep) the
    // timeline may have crossed several steps at once, so every gate up to the target is checked, not
    // only the current step's.
    const gateIndex = this.plan.isStopwatch ? -1 : this.findGateIndexBefore(targetElapsed);
    if (gateIndex >= 0) {
      const gate = this.plan.steps[gateIndex]!;
      const consumedUntilGate = Math.max(0, gate.endOffsetMs - prevElapsed);
      if (gateIndex !== this.currentStepIndex) this.stepInstanceCounter += 1;
      this.currentStepIndex = gateIndex;
      this.timelineElapsedMs = gate.endOffsetMs;
      this.effectiveActiveMs += consumedUntilGate;
      this.state = 'WAITING_BLOCK_CONFIRM';
      // Time spent waiting at the gate while away counts as paused time.
      this.pauseStartedMonoMs = nowMono - Math.max(0, rawMonoDelta - consumedUntilGate);
      events.push({
        type: 'BLOCK_WAITING_CONFIRM',
        completedBlockIndex: gate.blockIndex,
        nextStep: this.plan.steps[gateIndex + 1]!,
      });
      return events;
    }

    // Check workout completion
    if (!this.plan.isStopwatch && targetElapsed >= this.plan.totalPlannedDurationMs) {
      const remainingToFinish = Math.max(0, this.plan.totalPlannedDurationMs - prevElapsed);
      this.timelineElapsedMs = this.plan.totalPlannedDurationMs;
      this.effectiveActiveMs += remainingToFinish;
      this.currentStepIndex = this.plan.steps.length - 1;
      this.state = 'COMPLETED';
      events.push({ type: 'SESSION_COMPLETED' });
      return events;
    }

    // Normal progression
    this.timelineElapsedMs = targetElapsed;
    this.effectiveActiveMs += rawMonoDelta;

    const newStepIdx = this.findStepIndexForOffset(this.timelineElapsedMs);
    if (newStepIdx !== this.currentStepIndex) {
      this.currentStepIndex = newStepIdx;
      this.stepInstanceCounter += 1;
      const enteredStep = this.plan.steps[newStepIdx]!;
      const nextStep = this.plan.steps[newStepIdx + 1] ?? null;
      events.push({ type: 'STEP_ENTERED', step: enteredStep, nextStep });
      return events;
    }

    const currentStep = this.plan.steps[this.currentStepIndex]!;

    // Intra-step warnings & countdown ticks (only for bounded countdown steps)
    if (!this.plan.isStopwatch || currentStep.phase === 'PREP') {
      const stepTotalMs = currentStep.endOffsetMs - currentStep.startOffsetMs;
      const stepRemainingMs = Math.max(0, currentStep.endOffsetMs - this.timelineElapsedMs);
      const stepElapsedMs = this.timelineElapsedMs - currentStep.startOffsetMs;
      const ceilRemainingSec = Math.ceil(stepRemainingMs / 1000);
      const countdownLimit = currentStep.effectiveConfig.countdownSeconds;

      // Halfway mark (for steps >= 40s during WORK)
      if (
        currentStep.phase === 'WORK' &&
        stepTotalMs >= 40_000 &&
        stepElapsedMs >= stepTotalMs / 2 &&
        stepElapsedMs - rawMonoDelta < stepTotalMs / 2
      ) {
        const halfKey = `${this.stepInstanceCounter}:half`;
        if (!this.firedCues.has(halfKey)) {
          this.firedCues.add(halfKey);
          events.push({ type: 'HALFWAY_REACHED', step: currentStep });
        }
      }

      // Spoken warning marks (e.g., 30s, 10s left)
      for (const markSec of warnMarksSec) {
        if (
          markSec > countdownLimit &&
          stepTotalMs >= (markSec + 10) * 1000 &&
          ceilRemainingSec === markSec
        ) {
          const warnKey = `${this.stepInstanceCounter}:warn:${markSec}`;
          if (!this.firedCues.has(warnKey)) {
            this.firedCues.add(warnKey);
            events.push({
              type: 'SECOND_WARNING',
              secondsRemaining: markSec,
              step: currentStep,
            });
          }
        }
      }

      // Final countdown ticks (e.g., 3, 2, 1)
      if (
        countdownLimit > 0 &&
        ceilRemainingSec >= 1 &&
        ceilRemainingSec <= countdownLimit &&
        stepTotalMs >= (countdownLimit + 2) * 1000
      ) {
        const cdKey = `${this.stepInstanceCounter}:cd:${ceilRemainingSec}`;
        if (!this.firedCues.has(cdKey)) {
          this.firedCues.add(cdKey);
          events.push({
            type: 'COUNTDOWN_TICK',
            secondsRemaining: ceilRemainingSec,
            step: currentStep,
          });
        }
      }
    }

    return events;
  }

  pause(): void {
    if (this.state !== 'RUNNING') return;
    this.tick([]); // Flush elapsed milliseconds right up to pause instant
    this.state = 'PAUSED';
    this.pauseStartedMonoMs = this.clock.monotonicNow();
  }

  resume(): void {
    if (this.state !== 'PAUSED') return;
    const nowMono = this.clock.monotonicNow();
    if (this.pauseStartedMonoMs != null) {
      this.totalPausedMs += Math.max(0, nowMono - this.pauseStartedMonoMs);
    }
    this.pauseStartedMonoMs = null;
    this.lastTickMonoMs = nowMono;
    this.lastTickWallMs = this.clock.wallNow();
    this.state = 'RUNNING';
  }

  confirmNextBlock(): EngineTransitionEvent[] {
    if (!this.plan || this.state !== 'WAITING_BLOCK_CONFIRM') return [];
    const nowMono = this.clock.monotonicNow();
    if (this.pauseStartedMonoMs != null) {
      this.totalPausedMs += Math.max(0, nowMono - this.pauseStartedMonoMs);
    }
    this.pauseStartedMonoMs = null;
    this.lastTickMonoMs = nowMono;
    this.currentStepIndex = Math.min(this.plan.steps.length - 1, this.currentStepIndex + 1);
    this.timelineElapsedMs = this.plan.steps[this.currentStepIndex]!.startOffsetMs;
    this.stepInstanceCounter += 1;
    this.state = 'RUNNING';
    const step = this.plan.steps[this.currentStepIndex]!;
    const next = this.plan.steps[this.currentStepIndex + 1] ?? null;
    return [{ type: 'STEP_ENTERED', step, nextStep: next }];
  }

  skipNext(): EngineTransitionEvent[] {
    if (!this.plan || this.state === 'IDLE' || this.state === 'COMPLETED') return [];
    if (this.state === 'RUNNING') {
      this.tick([]);
    }
    if (this.currentStepIndex >= this.plan.steps.length - 1) {
      this.timelineElapsedMs = this.plan.totalPlannedDurationMs;
      this.state = 'COMPLETED';
      return [{ type: 'SESSION_COMPLETED' }];
    }
    this.currentStepIndex += 1;
    const nextStep = this.plan.steps[this.currentStepIndex]!;
    this.timelineElapsedMs = nextStep.startOffsetMs;
    this.lastTickMonoMs = this.clock.monotonicNow();
    this.stepInstanceCounter += 1;
    if (this.state === 'WAITING_BLOCK_CONFIRM') {
      this.state = 'RUNNING';
    }
    return [
      {
        type: 'STEP_ENTERED',
        step: nextStep,
        nextStep: this.plan.steps[this.currentStepIndex + 1] ?? null,
      },
    ];
  }

  skipPrevious(): EngineTransitionEvent[] {
    if (!this.plan || this.state === 'IDLE' || this.state === 'COMPLETED') return [];
    if (this.state === 'RUNNING') {
      this.tick([]);
    }
    const currentStep = this.plan.steps[this.currentStepIndex]!;
    const stepElapsed = this.timelineElapsedMs - currentStep.startOffsetMs;

    // If > 3 seconds into the current step, restart current step; otherwise jump to previous step!
    if (stepElapsed <= 3_000 && this.currentStepIndex > 0) {
      this.currentStepIndex -= 1;
    }
    const targetStep = this.plan.steps[this.currentStepIndex]!;
    this.timelineElapsedMs = targetStep.startOffsetMs;
    this.lastTickMonoMs = this.clock.monotonicNow();
    this.stepInstanceCounter += 1;
    return [
      {
        type: 'STEP_ENTERED',
        step: targetStep,
        nextStep: this.plan.steps[this.currentStepIndex + 1] ?? null,
      },
    ];
  }

  restartStep(): EngineTransitionEvent[] {
    if (!this.plan || this.state === 'IDLE') return [];
    const targetStep = this.plan.steps[this.currentStepIndex]!;
    this.timelineElapsedMs = targetStep.startOffsetMs;
    this.lastTickMonoMs = this.clock.monotonicNow();
    this.stepInstanceCounter += 1;
    return [
      {
        type: 'STEP_ENTERED',
        step: targetStep,
        nextStep: this.plan.steps[this.currentStepIndex + 1] ?? null,
      },
    ];
  }

  /**
   * Dynamically adds or subtracts milliseconds on the current active step (`RF-TRN-008`, `CA-010`).
   * If subtracting causes remaining time `<= 0`, cleanly transitions immediately to next step!
   */
  adjustCurrentStepDuration(deltaMs: number): EngineTransitionEvent[] {
    if (!this.plan || this.state === 'IDLE' || this.state === 'COMPLETED' || this.plan.isStopwatch) {
      return [];
    }
    if (this.state === 'RUNNING') {
      this.tick([]);
    }

    const step = this.plan.steps[this.currentStepIndex]!;
    const stepElapsed = this.timelineElapsedMs - step.startOffsetMs;
    const currentEffectiveDuration = step.endOffsetMs - step.startOffsetMs;
    const newRemaining = currentEffectiveDuration - stepElapsed + deltaMs;

    if (newRemaining <= 0) {
      return this.skipNext();
    }

    step.adjustedDeltaMs += deltaMs;
    this.plan.totalPlannedDurationMs = recalculateTimelineOffsets(this.plan.steps);
    return [];
  }

  addSessionWaterMl(volumeMl: number): void {
    this.waterConsumedDuringSessionMl += Math.max(0, volumeMl);
  }

  getSnapshot(): TimerSnapshot | null {
    if (!this.plan || this.state === 'IDLE') return null;
    const step = this.plan.steps[this.currentStepIndex]!;
    const nextStep = this.plan.steps[this.currentStepIndex + 1] ?? null;

    const stepTotalDurationMs = step.endOffsetMs - step.startOffsetMs;
    const stepElapsedMs = Math.max(0, this.timelineElapsedMs - step.startOffsetMs);
    const stepRemainingMs =
      this.plan.isStopwatch && step.phase === 'WORK'
        ? stepElapsedMs
        : Math.max(0, step.endOffsetMs - this.timelineElapsedMs);
    const stepProgress =
      this.plan.isStopwatch && step.phase === 'WORK'
        ? 1
        : Math.min(1, stepElapsedMs / Math.max(1, stepTotalDurationMs));

    const totalRemainingMs = this.plan.isStopwatch
      ? 0
      : Math.max(0, this.plan.totalPlannedDurationMs - this.timelineElapsedMs);
    const totalProgress = this.plan.isStopwatch
      ? 1
      : Math.min(1, this.timelineElapsedMs / Math.max(1, this.plan.totalPlannedDurationMs));

    let completedWorkSetsCount = 0;
    const completedBlockIndices = new Set<number>();

    for (let i = 0; i < this.currentStepIndex; i++) {
      const s = this.plan.steps[i]!;
      if (s.phase === 'WORK') completedWorkSetsCount += 1;
      if (s.isLastStepOfBlock) completedBlockIndices.add(s.blockIndex);
    }
    if (this.state === 'COMPLETED') {
      completedWorkSetsCount = this.plan.totalWorkSets;
      for (let b = 0; b < this.plan.totalBlocks; b++) completedBlockIndices.add(b);
    }

    let livePausedMs = this.totalPausedMs;
    if (
      (this.state === 'PAUSED' || this.state === 'WAITING_BLOCK_CONFIRM') &&
      this.pauseStartedMonoMs != null
    ) {
      livePausedMs += Math.max(0, this.clock.monotonicNow() - this.pauseStartedMonoMs);
    }

    return {
      sessionId: this.sessionId,
      state: this.state,
      plan: this.plan,
      currentStep: step,
      nextStep,
      currentStepIndex: this.currentStepIndex,
      stepElapsedMs,
      stepRemainingMs,
      stepTotalDurationMs,
      stepProgress,
      totalTimelineElapsedMs: this.timelineElapsedMs,
      totalRemainingMs,
      totalProgress,
      effectiveActiveMs: this.effectiveActiveMs,
      totalPausedMs: livePausedMs,
      completedBlocksCount: completedBlockIndices.size,
      completedWorkSetsCount,
      startedAtIso: this.startedAtIso,
      logicalDate: this.logicalDate,
      waterConsumedDuringSessionMl: this.waterConsumedDuringSessionMl,
    };
  }

  serializeCheckpoint(): ActiveWorkoutCheckpoint | null {
    if (!this.plan || this.state === 'IDLE' || this.state === 'COMPLETED') return null;
    return {
      sessionId: this.sessionId,
      plan: this.plan,
      logicalDate: this.logicalDate,
      startedAtIso: this.startedAtIso,
      startedAtWallMs: this.startedAtWallMs,
      lastCheckpointWallMs: this.clock.wallNow(),
      accumulatedTimelineElapsedMs: this.timelineElapsedMs,
      effectiveActiveMs: this.effectiveActiveMs,
      totalPausedMs: this.totalPausedMs,
      wasRunning: this.state === 'RUNNING',
      currentStepIndex: this.currentStepIndex,
      waterConsumedDuringSessionMl: this.waterConsumedDuringSessionMl,
    };
  }

  reset(): void {
    this.plan = null;
    this.state = 'IDLE';
    this.firedCues.clear();
  }

  /** First manual-confirm block end between the current step and `targetElapsedMs`, or -1. */
  private findGateIndexBefore(targetElapsedMs: number): number {
    if (!this.plan) return -1;
    const last = this.plan.steps.length - 1;
    for (let i = this.currentStepIndex; i < last; i++) {
      const s = this.plan.steps[i]!;
      if (s.startOffsetMs >= targetElapsedMs) break;
      if (
        s.isLastStepOfBlock &&
        s.effectiveConfig.blockEndBehavior === 'MANUAL_CONFIRM' &&
        targetElapsedMs >= s.endOffsetMs
      ) {
        return i;
      }
    }
    return -1;
  }

  private findStepIndexForOffset(offsetMs: number): number {
    if (!this.plan || this.plan.steps.length === 0) return 0;
    for (let i = 0; i < this.plan.steps.length; i++) {
      const s = this.plan.steps[i]!;
      if (offsetMs >= s.startOffsetMs && offsetMs < s.endOffsetMs) {
        return i;
      }
    }
    return this.plan.steps.length - 1;
  }
}
