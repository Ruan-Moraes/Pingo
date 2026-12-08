import { DEFAULT_APP_SETTINGS, type AppSettings } from '@/entities/app-settings';
import { compileWorkoutTimeline } from '@/entities/workout';
import { WorkoutTimerEngine } from '@/features/run-workout-session/timerEngine';
import { buildUpcomingWorkoutStatus, buildWorkoutStatusContent } from '@/features/workout-live-status';
import { i18n } from '@/shared/i18n';
import { FakeClock } from '@/shared/lib/clock';

beforeAll(async () => {
  await i18n.changeLanguage('pt-BR');
});

const block = (id: string, sortOrder: number, setsCount: number) => ({
  id,
  sortOrder,
  name: id,
  blockMode: 'INTERVAL' as const,
  prepDurationMs: sortOrder === 0 ? 10_000 : 0,
  workDurationMs: 20_000,
  restDurationMs: 10_000,
  setsCount,
  cyclesCount: 1,
  cycleRestDurationMs: 0,
  blockRestDurationMs: 0,
  exercises: [],
});

function startEngine(settings: AppSettings = DEFAULT_APP_SETTINGS, blocks = [block('b1', 0, 3)]) {
  const clock = new FakeClock('2026-11-25T15:00:00.000Z');
  const engine = new WorkoutTimerEngine(clock);
  const plan = compileWorkoutTimeline(
    { id: 'w', name: 'Treino', category: 'TABATA', overrides: null, blocks },
    settings,
  );
  engine.start(plan, '2026-11-25');
  return { clock, engine };
}

const manualConfirm: AppSettings = { ...DEFAULT_APP_SETTINGS, blockEndBehavior: 'MANUAL_CONFIRM' };

describe('Workout timer in the background', () => {
  it('catches up on time the app spent suspended in a single tick', () => {
    // PREP 10 · WORK 20 · REST 10 · WORK 20 · REST 10 · WORK 20
    const { clock, engine } = startEngine();
    clock.advanceMs(45_000); // no ticks while away: one tick on return
    const events = engine.tick();
    const snap = engine.getSnapshot()!;

    expect(events.some((e) => e.type === 'STEP_ENTERED')).toBe(true);
    expect(snap.state).toBe('RUNNING');
    expect(snap.currentStepIndex).toBe(3);
    expect(snap.currentStep.phase).toBe('WORK');
    expect(snap.stepRemainingMs).toBe(15_000);
    expect(snap.effectiveActiveMs).toBe(45_000);
  });

  it('completes a workout that ended while away', () => {
    const { clock, engine } = startEngine();
    clock.advanceMs(5 * 60_000);
    const events = engine.tick();
    expect(events).toEqual([{ type: 'SESSION_COMPLETED' }]);
    expect(engine.getSnapshot()!.effectiveActiveMs).toBe(90_000);
  });

  it('stops at a manual-confirm block gate crossed while away and counts the wait as paused', () => {
    // Block 1: PREP 10 · WORK 20 (gate at 30 s) · Block 2: WORK 20 · REST 10 · WORK 20
    const { clock, engine } = startEngine(manualConfirm, [block('b1', 0, 1), block('b2', 1, 2)]);
    clock.advanceMs(70_000);
    const events = engine.tick();
    const snap = engine.getSnapshot()!;

    expect(events.map((e) => e.type)).toEqual(['BLOCK_WAITING_CONFIRM']);
    expect(snap.state).toBe('WAITING_BLOCK_CONFIRM');
    expect(snap.currentStep.blockIndex).toBe(0);
    expect(snap.totalTimelineElapsedMs).toBe(30_000);
    expect(snap.effectiveActiveMs).toBe(30_000);
    expect(snap.totalPausedMs).toBe(40_000);

    engine.confirmNextBlock();
    expect(engine.getSnapshot()!.currentStep.blockIndex).toBe(1);
    expect(engine.getSnapshot()!.totalPausedMs).toBe(40_000);
  });

  it('restores a checkpoint across a gate instead of skipping it', () => {
    const { clock, engine } = startEngine(manualConfirm, [block('b1', 0, 1), block('b2', 1, 2)]);
    clock.advanceMs(5_000);
    engine.tick();
    const checkpoint = engine.serializeCheckpoint()!;

    clock.advanceMs(60_000);
    const restored = new WorkoutTimerEngine(clock);
    const events = restored.restoreFromCheckpoint(checkpoint, true);
    expect(events.map((e) => e.type)).toEqual(['BLOCK_WAITING_CONFIRM']);
    expect(restored.getSnapshot()!.state).toBe('WAITING_BLOCK_CONFIRM');
    expect(restored.getSnapshot()!.totalTimelineElapsedMs).toBe(30_000);
  });
});

describe('Upcoming steps for the Android foreground service', () => {
  it('lists every remaining step with its wall-clock window and ends with completion', () => {
    const { clock, engine } = startEngine();
    clock.advanceMs(15_000); // 5 s into WORK set 1
    engine.tick();
    const snap = engine.getSnapshot()!;
    const now = 1_000_000;
    const { upcoming, endsWith } = buildUpcomingWorkoutStatus(snap, { now, locale: 'pt-BR' });

    expect(endsWith).toBe('completion');
    expect(upcoming.map((c) => c.phase)).toEqual(['REST', 'WORK', 'REST', 'WORK']);
    expect(upcoming[0]!.stepStartedAtMs).toBe(now + 15_000);
    expect(upcoming[0]!.stepEndsAtMs).toBe(now + 25_000);
    expect(upcoming[1]!.title).toBe('TRABALHO · Série 2/3');
    expect(upcoming[3]!.stepEndsAtMs).toBe(now + 75_000);
    expect(upcoming.every((c) => c.progress === 0 && !c.paused)).toBe(true);
  });

  it('stops at a manual-confirm block gate', () => {
    const { engine } = startEngine(manualConfirm, [block('b1', 0, 1), block('b2', 1, 2)]);
    const { upcoming, endsWith } = buildUpcomingWorkoutStatus(engine.getSnapshot()!, { now: 0 });
    expect(endsWith).toBe('blockGate');
    expect(upcoming.map((c) => c.phase)).toEqual(['WORK']);
  });

  it('has nothing ahead while paused', () => {
    const { engine } = startEngine();
    engine.pause();
    expect(buildUpcomingWorkoutStatus(engine.getSnapshot()!).upcoming).toEqual([]);
  });

  it('shows a block waiting for confirmation as frozen, with a full bar', () => {
    const { clock, engine } = startEngine(manualConfirm, [block('b1', 0, 1), block('b2', 1, 2)]);
    clock.advanceMs(31_000);
    engine.tick();
    const c = buildWorkoutStatusContent(engine.getSnapshot()!, { now: 0 });
    expect(c.paused).toBe(true);
    expect(c.stepEndsAtMs).toBeNull();
    expect(c.progress).toBe(1);
    expect(c.body).toBe(i18n.t('workouts.player.waitingBlockConfirm'));
  });
});
