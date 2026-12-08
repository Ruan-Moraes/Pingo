import { requireOptionalNativeModule } from 'expo';

/**
 * Clock abstraction (`RNF-005`, `RNF-015`, `CC-007`).
 * Uses a monotonic clock for elapsed timer deltas so wall-clock jumps never corrupt an active workout
 * countdown, while exposing wall-clock timestamps for persistence and calendar logic.
 *
 * The monotonic source is the native `LiveTimer` module (`modules/live-timer`): Android's
 * `SystemClock.elapsedRealtime()` and iOS's `CLOCK_MONOTONIC`, both of which keep counting while the
 * device sleeps. `performance.now()` stops during deep sleep (screen locked), which froze a running
 * workout for as long as the phone slept; it is only the fallback for Expo Go, web and Jest.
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

interface LiveTimerClock {
  elapsedRealtimeMs(): number;
}

const nativeClock = (() => {
  try {
    return requireOptionalNativeModule<LiveTimerClock>('LiveTimer');
  } catch {
    return null;
  }
})();

const fallbackMonotonicNow = (): number =>
  typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();

export const systemClock: ClockPort = {
  monotonicNow: nativeClock ? () => nativeClock.elapsedRealtimeMs() : fallbackMonotonicNow,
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
