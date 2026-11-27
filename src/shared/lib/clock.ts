/**
 * Clock abstraction (`RNF-005`, `RNF-015`, `CC-007`).
 * Uses monotonic clock (`performance.now()`) for elapsed timer deltas
 * so wall-clock jumps never corrupt an active workout countdown, while
 * exposing wall-clock timestamps for persistence and calendar logic.
 */
export interface ClockPort {
  /** Monotonic milliseconds since runtime start (immune to manual clock changes). */
  monotonicNow(): number;
  /** Current UTC epoch milliseconds (`Date.now()`). */
  wallNow(): number;
  /** Current Date object. */
  dateNow(): Date;
  /** Current local timezone offset in minutes (`Date.getTimezoneOffset()`). */
  timezoneOffsetMinutes(): number;
}

export const systemClock: ClockPort = {
  monotonicNow: () =>
    typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now(),
  wallNow: () => Date.now(),
  dateNow: () => new Date(),
  timezoneOffsetMinutes: () => -new Date().getTimezoneOffset(),
};

/**
 * Deterministic controllable clock for unit and integration testing (`RNF-015`).
 */
export class FakeClock implements ClockPort {
  private monoMs: number;
  private wallMs: number;
  private tzOffsetMin: number;

  constructor(initialIso = '2026-11-25T12:00:00.000Z', tzOffsetMin = -180) {
    this.wallMs = new Date(initialIso).getTime();
    this.monoMs = 1_000;
    this.tzOffsetMin = tzOffsetMin;
  }

  monotonicNow(): number {
    return this.monoMs;
  }

  wallNow(): number {
    return this.wallMs;
  }

  dateNow(): Date {
    return new Date(this.wallMs);
  }

  timezoneOffsetMinutes(): number {
    return this.tzOffsetMin;
  }

  /** Advances both monotonic and wall clocks together (normal passage of time). */
  advanceMs(deltaMs: number): void {
    this.monoMs += deltaMs;
    this.wallMs += deltaMs;
  }

  /** Simulates user manually jumping device wall clock without monotonic time passing (`CC-007`). */
  jumpWallClockMs(deltaMs: number): void {
    this.wallMs += deltaMs;
  }

  setTimezoneOffsetMinutes(offsetMin: number): void {
    this.tzOffsetMin = offsetMin;
  }
}
