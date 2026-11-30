import type { FocusPhaseKind, FocusSessionStatus } from '@/entities/focus';
import { systemClock, type ClockPort } from '@/shared/lib/clock';

/**
 * Pomodoro cycle engine.
 *
 * Timing is derived from the wall-clock end time of the running phase, never from counting ticks, so the
 * remaining time is right after the app was backgrounded, suspended by the OS or killed and restored from a
 * checkpoint. When several phases elapsed while the app was away (auto-start on), `tick` replays them in
 * order, each one ending at its scheduled time.
 */
export type FocusRunState = 'IDLE' | 'RUNNING' | 'PAUSED';

export interface FocusCycleConfig {
  workMs: number;
  shortBreakMs: number;
  longBreakMs: number;
  longBreakEvery: number;
  autoStartBreaks: boolean;
  autoStartFocus: boolean;
}

export interface FocusTaskRef {
  taskId: string | null;
  taskTitle: string | null;
}

/** A finished phase, ready to be stored as a `focus_sessions` row. */
export interface FocusPhaseRecord extends FocusTaskRef {
  kind: FocusPhaseKind;
  status: FocusSessionStatus;
  startedAtWallMs: number;
  endedAtWallMs: number;
  plannedMs: number;
  actualMs: number;
  pausedMs: number;
  interruptions: number;
  waterMlDuring: number;
}

export type FocusEngineEvent =
  | { type: 'PHASE_ENDED'; record: FocusPhaseRecord; nextPhase: FocusPhaseKind; autoStarted: boolean };

export interface FocusCheckpoint extends FocusTaskRef {
  version: 1;
  config: FocusCycleConfig;
  state: FocusRunState;
  phase: FocusPhaseKind;
  /** Focus sessions completed since the last long break. */
  completedInCycle: number;
  phaseDurationMs: number;
  /** First start of the current phase (wall ms), 0 while idle. */
  phaseStartedAtWallMs: number;
  /** Scheduled end while RUNNING. */
  endsAtWallMs: number;
  /** Remaining time frozen while PAUSED. */
  remainingMsWhenPaused: number;
  pausedMs: number;
  pauseStartedAtWallMs: number;
  interruptions: number;
  waterMlDuring: number;
}

export interface FocusSnapshot extends FocusTaskRef {
  state: FocusRunState;
  phase: FocusPhaseKind;
  durationMs: number;
  remainingMs: number;
  /** 0..1 of the current phase. */
  progress: number;
  completedInCycle: number;
  longBreakEvery: number;
  endsAtWallMs: number | null;
  interruptions: number;
  waterMlDuring: number;
}

export function phaseDuration(config: FocusCycleConfig, phase: FocusPhaseKind): number {
  if (phase === 'FOCUS') return config.workMs;
  if (phase === 'SHORT_BREAK') return config.shortBreakMs;
  return config.longBreakMs;
}

export class FocusEngine {
  private cp: FocusCheckpoint;

  constructor(
    config: FocusCycleConfig,
    private clock: ClockPort = systemClock,
  ) {
    this.cp = {
      version: 1,
      config,
      state: 'IDLE',
      phase: 'FOCUS',
      completedInCycle: 0,
      phaseDurationMs: config.workMs,
      phaseStartedAtWallMs: 0,
      endsAtWallMs: 0,
      remainingMsWhenPaused: 0,
      pausedMs: 0,
      pauseStartedAtWallMs: 0,
      interruptions: 0,
      waterMlDuring: 0,
      taskId: null,
      taskTitle: null,
    };
  }

  static restore(checkpoint: FocusCheckpoint, clock: ClockPort = systemClock): FocusEngine {
    const e = new FocusEngine(checkpoint.config, clock);
    e.cp = { ...checkpoint };
    return e;
  }

  /** New durations apply to the next phase; a running phase keeps its own length. */
  updateConfig(config: FocusCycleConfig): void {
    this.cp.config = config;
    if (this.cp.state === 'IDLE') this.cp.phaseDurationMs = phaseDuration(config, this.cp.phase);
  }

  setTask(task: FocusTaskRef): void {
    this.cp.taskId = task.taskId;
    this.cp.taskTitle = task.taskTitle;
  }

  /** Starts the upcoming phase (focus by default). */
  start(phase: FocusPhaseKind = this.cp.phase): void {
    if (this.cp.state !== 'IDLE') return;
    this.beginPhase(phase, this.clock.wallNow());
  }

  pause(): void {
    if (this.cp.state !== 'RUNNING') return;
    const now = this.clock.wallNow();
    this.cp.remainingMsWhenPaused = Math.max(0, this.cp.endsAtWallMs - now);
    this.cp.pauseStartedAtWallMs = now;
    this.cp.state = 'PAUSED';
  }

  resume(): void {
    if (this.cp.state !== 'PAUSED') return;
    const now = this.clock.wallNow();
    this.cp.pausedMs += Math.max(0, now - this.cp.pauseStartedAtWallMs);
    this.cp.endsAtWallMs = now + this.cp.remainingMsWhenPaused;
    this.cp.state = 'RUNNING';
  }

  addInterruption(): void {
    if (this.cp.state !== 'IDLE' && this.cp.phase === 'FOCUS') this.cp.interruptions += 1;
  }

  addWater(ml: number): void {
    if (this.cp.state !== 'IDLE') this.cp.waterMlDuring += Math.max(0, Math.round(ml));
  }

  /**
   * Ends the running phase early. A focus session becomes ABANDONED and the cycle stays where it was;
   * a break becomes SKIPPED and the next focus session is ready.
   */
  stopEarly(): FocusPhaseRecord | null {
    if (this.cp.state === 'IDLE') return null;
    const now = this.clock.wallNow();
    const remaining = this.remainingAt(now);
    if (this.cp.state === 'PAUSED') this.cp.pausedMs += Math.max(0, now - this.cp.pauseStartedAtWallMs);
    const isFocus = this.cp.phase === 'FOCUS';
    const record = this.buildRecord(isFocus ? 'ABANDONED' : 'SKIPPED', now, this.cp.phaseDurationMs - remaining);
    this.goIdle('FOCUS');
    return record;
  }

  /**
   * Advances time. Returns one event per phase that ended since the last tick (more than one only after
   * the app was away with auto-start on).
   */
  tick(): FocusEngineEvent[] {
    const events: FocusEngineEvent[] = [];
    const now = this.clock.wallNow();
    let guard = 0;
    while (this.cp.state === 'RUNNING' && now >= this.cp.endsAtWallMs && guard < 64) {
      guard++;
      const endedAt = this.cp.endsAtWallMs;
      const record = this.buildRecord('COMPLETED', endedAt, this.cp.phaseDurationMs);
      const next = this.nextPhaseAfter(this.cp.phase);
      if (this.cp.phase === 'FOCUS') this.cp.completedInCycle += 1;
      if (this.cp.phase === 'LONG_BREAK') this.cp.completedInCycle = 0;
      const auto = next === 'FOCUS' ? this.cp.config.autoStartFocus : this.cp.config.autoStartBreaks;
      if (auto) this.beginPhase(next, endedAt);
      else this.goIdle(next);
      events.push({ type: 'PHASE_ENDED', record, nextPhase: next, autoStarted: auto });
    }
    return events;
  }

  /** Puts the engine back to a ready focus session and restarts the long-break count. */
  reset(): void {
    this.cp.completedInCycle = 0;
    this.goIdle('FOCUS');
  }

  getSnapshot(): FocusSnapshot {
    const now = this.clock.wallNow();
    const remaining = this.remainingAt(now);
    const duration = this.cp.phaseDurationMs;
    return {
      state: this.cp.state,
      phase: this.cp.phase,
      durationMs: duration,
      remainingMs: remaining,
      progress: duration > 0 ? Math.min(1, Math.max(0, 1 - remaining / duration)) : 0,
      completedInCycle: this.cp.completedInCycle,
      longBreakEvery: this.cp.config.longBreakEvery,
      endsAtWallMs: this.cp.state === 'RUNNING' ? this.cp.endsAtWallMs : null,
      interruptions: this.cp.interruptions,
      waterMlDuring: this.cp.waterMlDuring,
      taskId: this.cp.taskId,
      taskTitle: this.cp.taskTitle,
    };
  }

  serialize(): FocusCheckpoint {
    return { ...this.cp };
  }

  private remainingAt(now: number): number {
    if (this.cp.state === 'RUNNING') return Math.max(0, this.cp.endsAtWallMs - now);
    if (this.cp.state === 'PAUSED') return this.cp.remainingMsWhenPaused;
    return this.cp.phaseDurationMs;
  }

  private nextPhaseAfter(phase: FocusPhaseKind): FocusPhaseKind {
    if (phase !== 'FOCUS') return 'FOCUS';
    return this.cp.completedInCycle + 1 >= this.cp.config.longBreakEvery ? 'LONG_BREAK' : 'SHORT_BREAK';
  }

  private beginPhase(phase: FocusPhaseKind, atWallMs: number): void {
    const duration = phaseDuration(this.cp.config, phase);
    this.cp.phase = phase;
    this.cp.state = 'RUNNING';
    this.cp.phaseDurationMs = duration;
    this.cp.phaseStartedAtWallMs = atWallMs;
    this.cp.endsAtWallMs = atWallMs + duration;
    this.cp.remainingMsWhenPaused = 0;
    this.cp.pausedMs = 0;
    this.cp.pauseStartedAtWallMs = 0;
    this.cp.interruptions = 0;
    this.cp.waterMlDuring = 0;
  }

  private goIdle(next: FocusPhaseKind): void {
    this.cp.state = 'IDLE';
    this.cp.phase = next;
    this.cp.phaseDurationMs = phaseDuration(this.cp.config, next);
    this.cp.phaseStartedAtWallMs = 0;
    this.cp.endsAtWallMs = 0;
    this.cp.remainingMsWhenPaused = 0;
    this.cp.pausedMs = 0;
    this.cp.pauseStartedAtWallMs = 0;
    this.cp.interruptions = 0;
    this.cp.waterMlDuring = 0;
  }

  private buildRecord(status: FocusSessionStatus, endedAt: number, activeMs: number): FocusPhaseRecord {
    return {
      kind: this.cp.phase,
      status,
      startedAtWallMs: this.cp.phaseStartedAtWallMs,
      endedAtWallMs: endedAt,
      plannedMs: this.cp.phaseDurationMs,
      actualMs: Math.max(0, Math.min(this.cp.phaseDurationMs, activeMs)),
      pausedMs: this.cp.pausedMs,
      interruptions: this.cp.interruptions,
      waterMlDuring: this.cp.waterMlDuring,
      taskId: this.cp.taskId,
      taskTitle: this.cp.taskTitle,
    };
  }
}
