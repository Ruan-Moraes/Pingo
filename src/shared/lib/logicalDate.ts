import { dateFormatter } from './dateFormat';
/**
 * Logical Date & Sleep Window Engine (`RN-014`, `RN-015`, `RN-026`, `CC-009`).
 *
 * Handles:
 * - Standard daytime schedules (e.g. wake `07:00` [420], sleep `23:00` [1380])
 * - Post-midnight schedules (e.g. wake `08:00` [480], sleep `01:30` [90])
 * - Night-shift schedules (e.g. wake `20:00` [1200], sleep `06:00` [360])
 */

export type DayRolloverMode = 'AUTO_SLEEP' | 'MIDNIGHT';

/** Formats a local Date's calendar components into `YYYY-MM-DD`. */
export function toCalendarDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Parses `YYYY-MM-DD` into a local Date at `12:00:00` noon (immune to DST midnight edge cases). */
export function fromCalendarDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y ?? 2026, (m ?? 1) - 1, d ?? 1, 12, 0, 0, 0);
}

/** Shifts a `YYYY-MM-DD` date key by `deltaDays` (`-1` = yesterday, `+1` = tomorrow). */
export function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const d = fromCalendarDateKey(dateKey);
  d.setDate(d.getDate() + deltaDays);
  return toCalendarDateKey(d);
}

/**
 * Computes the rollover minute (`0..360`) when a schedule crosses midnight (`RN-014`).
 * Example: wake `08:00` (`480`), sleep `01:30` (`90`) -> rollover is `min(90 + 60, 480 - 60) = 150` (`02:30`).
 * Any water logged at `00:45` still belongs to the previous calendar day!
 */
export function computeRolloverMinute(
  wakeTimeMin: number,
  sleepTimeMin: number,
  mode: DayRolloverMode,
): number {
  if (mode === 'MIDNIGHT') return 0;

  // Crosses midnight when sleepTimeMin < wakeTimeMin (e.g. sleep 01:30 [90], wake 08:00 [480])
  if (sleepTimeMin < wakeTimeMin) {
    // Late sleeper (sleep between 00:00 and 04:59, wake after sleep)
    if (sleepTimeMin <= 300 && wakeTimeMin >= sleepTimeMin + 120) {
      return Math.min(sleepTimeMin + 60, wakeTimeMin - 60);
    }
    // Full night shift (e.g. wake 19:00 [1140], sleep 07:00 [420]):
    // Cycle starts on evening of D and ends after sleep on D+1 (~sleep + 60 min)
    const midpointSleep = Math.min(sleepTimeMin + 60, Math.floor((sleepTimeMin + wakeTimeMin) / 2));
    return midpointSleep;
  }

  return 0;
}

/**
 * Computes the canonical `logical_date` (`YYYY-MM-DD`) for a given timestamp (`RN-014`).
 */
export function getLogicalDateKey(
  timestamp: Date,
  wakeTimeMin: number,
  sleepTimeMin: number,
  mode: DayRolloverMode = 'AUTO_SLEEP',
): string {
  const rolloverMin = computeRolloverMinute(wakeTimeMin, sleepTimeMin, mode);
  const currentMin = timestamp.getHours() * 60 + timestamp.getMinutes();
  const baseKey = toCalendarDateKey(timestamp);

  if (rolloverMin > 0 && currentMin < rolloverMin) {
    return addDaysToDateKey(baseKey, -1);
  }
  return baseKey;
}

/** Formats minutes since midnight (`0..1439`) to `HH:mm` or localized 12h/24h string. */
export function formatMinutesOfDay(minutesFromMidnight: number, locale?: string): string {
  const normalized = ((Math.round(minutesFromMidnight) % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  if (!locale) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
  const ref = new Date(2026, 0, 1, h, m, 0, 0);
  return dateFormatter(locale, { hour: '2-digit', minute: '2-digit' }).format(ref);
}

/** Parses `HH:mm` into minutes since midnight (`0..1439`). */
export function parseTimeHmToMinutes(hm: string): number {
  const [hStr, mStr] = hm.trim().split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return 420; // fallback 07:00
  }
  return h * 60 + m;
}

/**
 * Duration in minutes of the awake window `(sleep - wake) mod 1440`.
 */
export function getAwakeDurationMinutes(wakeTimeMin: number, sleepTimeMin: number): number {
  const diff = (sleepTimeMin - wakeTimeMin + 1440) % 1440;
  return diff === 0 ? 960 : diff; // fallback 16h if identical
}

/**
 * Checks whether `minuteOfDay` (`0..1439`) lies inside a potentially midnight-wrapping `[startMin, endMin)` interval.
 */
export function isMinuteWithinWindow(
  minuteOfDay: number,
  startMin: number,
  endMin: number,
): boolean {
  const m = ((minuteOfDay % 1440) + 1440) % 1440;
  const s = ((startMin % 1440) + 1440) % 1440;
  const e = ((endMin % 1440) + 1440) % 1440;
  if (s === e) return false;
  if (s < e) {
    return m >= s && m < e;
  }
  // Wraps across midnight (e.g. 08:00 [480] -> 01:30 [90])
  return m >= s || m < e;
}

/** Choices offered for "stop drinking before bed", in minutes (0 = no cutoff). */
export const BEDTIME_CUTOFF_OPTIONS = [0, 60, 120, 180] as const;
/** Default cutoff: urologists usually advise stopping fluids 2–3 h before bed to avoid waking up to pee. */
export const DEFAULT_BEDTIME_CUTOFF_MIN = 120;

/**
 * Minute of day after which drinking is no longer advised: `sleep − cutoff`. The cutoff is shortened so at
 * least 4 h of the awake window stay available for drinking (very short days keep most of their window).
 */
export function getDrinkingWindowEndMinute(wakeTimeMin: number, sleepTimeMin: number, cutoffMin: number): number {
  const awake = getAwakeDurationMinutes(wakeTimeMin, sleepTimeMin);
  const cutoff = Math.max(0, Math.min(cutoffMin || 0, awake - 240));
  return (((sleepTimeMin - cutoff) % 1440) + 1440) % 1440;
}

/** True between the drinking cutoff and the next wake-up, i.e. while water is no longer advised. */
export function isInBedtimeCutoff(
  minuteOfDay: number,
  wakeTimeMin: number,
  sleepTimeMin: number,
  cutoffMin: number,
): boolean {
  if (!cutoffMin) return false;
  const end = getDrinkingWindowEndMinute(wakeTimeMin, sleepTimeMin, cutoffMin);
  return isMinuteWithinWindow(minuteOfDay, end, wakeTimeMin);
}
