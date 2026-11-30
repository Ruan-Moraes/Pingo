import { getVolumeUnitLabel, mlToDisplayVolume, volumeToCanonicalMl, type VolumeUnit } from './units';

/**
 * How a stepper value can be typed. The stepper keeps its own unit (seconds, minutes of the day, ml…);
 * this only converts between that value and the text the user edits.
 *
 * Nothing here can produce a negative number: the patterns accept digits (and a separator) only. Range
 * limits (min/max) are applied by the stepper after parsing.
 */
export type StepperEntry =
  | { kind: 'integer'; suffix?: string }
  | { kind: 'decimal'; decimals?: number; suffix?: string }
  /** Value in seconds. "130" → 1:30 (like a timer keypad), "45" → 0:45, "1:30" → 1:30. */
  | { kind: 'duration' }
  /** Value in minutes of the day. "730" → 07:30, "22" → 22:00, "22:15" → 22:15. */
  | { kind: 'clock' }
  /** Value in ml, typed in the user's volume unit (ml, L or fl oz). */
  | { kind: 'volume'; unit: VolumeUnit };

export type EntryKeyboard = 'number-pad' | 'decimal-pad';

export function entryKeyboard(entry: StepperEntry): EntryKeyboard {
  if (entry.kind === 'decimal') return 'decimal-pad';
  if (entry.kind === 'volume') return entry.unit === 'ml' ? 'number-pad' : 'decimal-pad';
  return 'number-pad';
}

/** Unit shown next to the field while typing ("kg", "ml", "L"…), or ''. */
export function entrySuffix(entry: StepperEntry): string {
  if (entry.kind === 'volume') return getVolumeUnitLabel(entry.unit);
  if (entry.kind === 'integer' || entry.kind === 'decimal') return entry.suffix ?? '';
  return '';
}

function decimalSeparator(locale: string): string {
  return (1.5).toLocaleString(locale).includes(',') ? ',' : '.';
}

function plainNumber(n: number, decimals: number, locale: string): string {
  const fixed = Number(n.toFixed(decimals)).toString(); // drops trailing zeros
  return fixed.replace('.', decimalSeparator(locale));
}

/** The current value as editable text (no unit, no thousands separator). */
export function entryToText(entry: StepperEntry, value: number, locale: string): string {
  switch (entry.kind) {
    case 'integer':
      return String(Math.round(value));
    case 'decimal':
      return plainNumber(value, entry.decimals ?? 1, locale);
    case 'duration': {
      const s = Math.max(0, Math.round(value));
      return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    }
    case 'clock': {
      const m = ((Math.round(value) % 1440) + 1440) % 1440;
      return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    }
    case 'volume': {
      const decimals = entry.unit === 'L' ? 2 : entry.unit === 'fl_oz' ? 1 : 0;
      return plainNumber(mlToDisplayVolume(value, entry.unit), decimals, locale);
    }
  }
}

function parseDecimal(text: string): number | null {
  const t = text.replace(',', '.');
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** Parses typed text into the stepper's value, or `null` when it is not a valid value of that kind. */
export function parseEntry(entry: StepperEntry, text: string): number | null {
  const t = text.trim().replace(/\s+/g, '');
  if (!t) return null;
  switch (entry.kind) {
    case 'integer':
      return /^\d{1,7}$/.test(t) ? Number(t) : null;
    case 'decimal': {
      const n = parseDecimal(t);
      if (n == null) return null;
      const f = 10 ** (entry.decimals ?? 1);
      return Math.round(n * f) / f;
    }
    case 'duration': {
      const withColon = /^(\d{1,3}):(\d{1,2})$/.exec(t);
      if (withColon) {
        const s = Number(withColon[2]);
        return s < 60 ? Number(withColon[1]) * 60 + s : null;
      }
      if (!/^\d{1,5}$/.test(t)) return null;
      if (t.length <= 2) return Number(t); // seconds
      const s = Number(t.slice(-2));
      return s < 60 ? Number(t.slice(0, -2)) * 60 + s : null;
    }
    case 'clock': {
      const withColon = /^(\d{1,2}):(\d{1,2})$/.exec(t);
      let h: number;
      let m: number;
      if (withColon) {
        h = Number(withColon[1]);
        m = Number(withColon[2]);
      } else if (/^\d{1,2}$/.test(t)) {
        h = Number(t);
        m = 0;
      } else if (/^\d{3,4}$/.test(t)) {
        h = Number(t.slice(0, -2));
        m = Number(t.slice(-2));
      } else {
        return null;
      }
      return h < 24 && m < 60 ? h * 60 + m : null;
    }
    case 'volume': {
      const n = parseDecimal(t);
      return n == null || n <= 0 ? null : volumeToCanonicalMl(n, entry.unit);
    }
  }
}
