import { FocusEngine, type FocusCycleConfig } from '@/features/run-focus-session/focusEngine';
import { localHourOf } from '@/entities/focus/analytics';
import { FakeClock } from '@/shared/lib/clock';

const MIN = 60_000;
const config = (over: Partial<FocusCycleConfig> = {}): FocusCycleConfig => ({
  workMs: 25 * MIN,
  shortBreakMs: 5 * MIN,
  longBreakMs: 15 * MIN,
  longBreakEvery: 4,
  autoStartBreaks: true,
  autoStartFocus: false,
  ...over,
});

describe('FocusEngine', () => {
  it('runs focus, then a short break, then waits for the next focus', () => {
    const clock = new FakeClock();
    const e = new FocusEngine(config(), clock);
    e.start();
    expect(e.getSnapshot()).toMatchObject({ state: 'RUNNING', phase: 'FOCUS', remainingMs: 25 * MIN });
    clock.advanceMs(10 * MIN);
    expect(e.tick()).toEqual([]);
    expect(e.getSnapshot().remainingMs).toBe(15 * MIN);
    clock.advanceMs(15 * MIN);
    const [ended] = e.tick();
    expect(ended?.record).toMatchObject({ kind: 'FOCUS', status: 'COMPLETED', actualMs: 25 * MIN });
    expect(ended?.nextPhase).toBe('SHORT_BREAK');
    expect(e.getSnapshot()).toMatchObject({ state: 'RUNNING', phase: 'SHORT_BREAK', completedInCycle: 1 });
    clock.advanceMs(5 * MIN);
    const [brk] = e.tick();
    expect(brk?.record.kind).toBe('SHORT_BREAK');
    expect(brk?.autoStarted).toBe(false);
    expect(e.getSnapshot()).toMatchObject({ state: 'IDLE', phase: 'FOCUS', remainingMs: 25 * MIN });
  });

  it('gives a long break after every N focus sessions and restarts the count', () => {
    const clock = new FakeClock();
    const e = new FocusEngine(config({ longBreakEvery: 2, autoStartFocus: true }), clock);
    e.start();
    clock.advanceMs(25 * MIN);
    expect(e.tick()[0]?.nextPhase).toBe('SHORT_BREAK');
    clock.advanceMs(5 * MIN);
    e.tick();
    clock.advanceMs(25 * MIN);
    expect(e.tick()[0]?.nextPhase).toBe('LONG_BREAK');
    clock.advanceMs(15 * MIN);
    e.tick();
    expect(e.getSnapshot()).toMatchObject({ phase: 'FOCUS', completedInCycle: 0 });
  });

  it('replays every phase that ended while the app was away, each at its scheduled end', () => {
    const clock = new FakeClock();
    const e = new FocusEngine(config({ autoStartFocus: true }), clock);
    e.start();
    const startedAt = clock.wallNow();
    const restored = FocusEngine.restore(e.serialize(), clock);
    clock.advanceMs(25 * MIN + 5 * MIN + 3 * MIN);
    const events = restored.tick();
    expect(events.map((x) => x.record.kind)).toEqual(['FOCUS', 'SHORT_BREAK']);
    expect(events[0]?.record.endedAtWallMs).toBe(startedAt + 25 * MIN);
    expect(events[1]?.record.endedAtWallMs).toBe(startedAt + 30 * MIN);
    expect(restored.getSnapshot()).toMatchObject({ phase: 'FOCUS', state: 'RUNNING', remainingMs: 22 * MIN });
  });

  it('freezes time while paused and counts the paused time', () => {
    const clock = new FakeClock();
    const e = new FocusEngine(config(), clock);
    e.start();
    clock.advanceMs(5 * MIN);
    e.pause();
    clock.advanceMs(60 * MIN);
    expect(e.tick()).toEqual([]);
    expect(e.getSnapshot().remainingMs).toBe(20 * MIN);
    e.resume();
    clock.advanceMs(20 * MIN);
    const [ended] = e.tick();
    expect(ended?.record.pausedMs).toBe(60 * MIN);
    expect(ended?.record.actualMs).toBe(25 * MIN);
  });

  it('records an early stop of focus as abandoned with the time actually focused, and keeps the cycle', () => {
    const clock = new FakeClock();
    const e = new FocusEngine(config(), clock);
    e.start();
    e.addInterruption();
    clock.advanceMs(12 * MIN);
    const rec = e.stopEarly();
    expect(rec).toMatchObject({ kind: 'FOCUS', status: 'ABANDONED', actualMs: 12 * MIN, interruptions: 1 });
    expect(e.getSnapshot()).toMatchObject({ state: 'IDLE', phase: 'FOCUS', completedInCycle: 0 });
  });

  it('marks a skipped break as SKIPPED and readies the next focus', () => {
    const clock = new FakeClock();
    const e = new FocusEngine(config(), clock);
    e.start();
    clock.advanceMs(25 * MIN);
    e.tick();
    e.addWater(250);
    clock.advanceMs(MIN);
    const rec = e.stopEarly();
    expect(rec).toMatchObject({ kind: 'SHORT_BREAK', status: 'SKIPPED', waterMlDuring: 250 });
    expect(e.getSnapshot()).toMatchObject({ state: 'IDLE', phase: 'FOCUS', completedInCycle: 1 });
  });

  it('keeps a running phase length when settings change, and applies them to the next one', () => {
    const clock = new FakeClock();
    const e = new FocusEngine(config(), clock);
    e.start();
    e.updateConfig(config({ workMs: 50 * MIN }));
    expect(e.getSnapshot().durationMs).toBe(25 * MIN);
    e.stopEarly();
    expect(e.getSnapshot().durationMs).toBe(50 * MIN);
  });
});

describe('localHourOf', () => {
  it('uses the offset stored with the session, across DST changes', () => {
    expect(localHourOf('2026-11-25T12:30:00.000Z', -180)).toBe(9);
    expect(localHourOf('2026-03-29T00:30:00.000Z', 120)).toBe(2);
    expect(localHourOf('2026-01-01T01:00:00.000Z', -300)).toBe(20);
  });
});
