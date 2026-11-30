/**
 * Canonical Units & Round-Trip Safe Conversions (`RN-001`, `RN-002`, `RN-003`).
 *
 * Canonical persistence units:
 * - Weight: integer grams (`weight_g`)
 * - Volume: integer milliliters (`volume_ml`)
 * - Duration: integer milliseconds (`duration_ms`)
 */

export type WeightUnit = 'kg' | 'lb';
export type VolumeUnit = 'ml' | 'L' | 'fl_oz';

export const GRAMS_PER_KG = 1000;
export const GRAMS_PER_LB = 453.59237;
export const ML_PER_LITER = 1000;
export const ML_PER_US_FL_OZ = 29.5735295625;

export const VALIDATION_LIMITS = {
  MIN_WEIGHT_G: 20_000, // 20 kg
  MAX_WEIGHT_G: 300_000, // 300 kg
  MIN_AGE: 12,
  MAX_AGE: 110,
  MIN_CONTAINER_ML: 10,
  MAX_CONTAINER_ML: 5_000,
  MIN_LOG_ML: 10,
  MAX_LOG_ML: 5_000,
  MIN_DAILY_GOAL_ML: 500,
  MAX_DAILY_GOAL_ML: 10_000,
  EXCESSIVE_HYDRATION_WARN_ML: 5_000,
} as const;

export function weightToCanonicalGrams(value: number, unit: WeightUnit): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  const grams = unit === 'kg' ? value * GRAMS_PER_KG : value * GRAMS_PER_LB;
  return Math.round(grams);
}

export function gramsToDisplayWeight(
  weightGrams: number,
  targetUnit: WeightUnit,
  originalValue?: number | null,
  originalUnit?: WeightUnit | null,
): number {
  if (
    originalValue != null &&
    originalUnit != null &&
    originalUnit === targetUnit &&
    Math.abs(weightToCanonicalGrams(originalValue, originalUnit) - weightGrams) <= 2
  ) {
    return Number(originalValue.toFixed(1));
  }
  const raw = targetUnit === 'kg' ? weightGrams / GRAMS_PER_KG : weightGrams / GRAMS_PER_LB;
  return Math.round(raw * 10) / 10;
}

export function formatWeight(
  weightGrams: number,
  targetUnit: WeightUnit,
  locale = 'pt-BR',
  originalValue?: number | null,
  originalUnit?: WeightUnit | null,
): string {
  const num = gramsToDisplayWeight(weightGrams, targetUnit, originalValue, originalUnit);
  const formatted = new Intl.NumberFormat(locale, {
    minimumFractionDigits: Number.isInteger(num) ? 0 : 1,
    maximumFractionDigits: 1,
  }).format(num);
  return `${formatted} ${targetUnit}`;
}

export function volumeToCanonicalMl(value: number, unit: VolumeUnit): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  switch (unit) {
    case 'ml':
      return Math.round(value);
    case 'L':
      return Math.round(value * ML_PER_LITER);
    case 'fl_oz':
      return Math.round(value * ML_PER_US_FL_OZ);
  }
}

export function mlToDisplayVolume(
  volumeMl: number,
  targetUnit: VolumeUnit,
  originalValue?: number | null,
  originalUnit?: VolumeUnit | null,
): number {
  if (
    originalValue != null &&
    originalUnit != null &&
    originalUnit === targetUnit &&
    Math.abs(volumeToCanonicalMl(originalValue, originalUnit) - volumeMl) <= 2
  ) {
    const decimals = targetUnit === 'L' ? 2 : targetUnit === 'fl_oz' ? 1 : 0;
    const factor = 10 ** decimals;
    return Math.round(originalValue * factor) / factor;
  }

  switch (targetUnit) {
    case 'ml':
      return Math.round(volumeMl);
    case 'L':
      return Math.round((volumeMl / ML_PER_LITER) * 100) / 100;
    case 'fl_oz':
      return Math.round((volumeMl / ML_PER_US_FL_OZ) * 10) / 10;
  }
}

export function getVolumeUnitLabel(unit: VolumeUnit): string {
  if (unit === 'fl_oz') return 'fl oz';
  return unit;
}

export function formatVolume(
  volumeMl: number,
  targetUnit: VolumeUnit,
  locale = 'pt-BR',
  originalValue?: number | null,
  originalUnit?: VolumeUnit | null,
): string {
  const value = mlToDisplayVolume(volumeMl, targetUnit, originalValue, originalUnit);
  const maxDecimals = targetUnit === 'L' ? 2 : targetUnit === 'fl_oz' ? 1 : 0;
  const formatted = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  }).format(value);
  return `${formatted} ${getVolumeUnitLabel(targetUnit)}`;
}

/**
 * Formats canonical milliseconds into crisp `MM:SS` or `HH:MM:SS` for `tabular-nums` timers.
 * Uses `Math.ceil(ms / 1000)` during active countdowns so `0.2s` remaining still displays `00:01`
 * and transitions to `00:00` / next step cleanly at `<= 0`.
 */
/** In ml mode, amounts from 1 000 ml show in liters ("1,52 L"), as everywhere in the app. */
export function formatVolumeSmart(ml: number, unit: VolumeUnit, locale: string): string {
  if (unit === 'ml' && Math.abs(ml) >= 1000) return formatVolume(ml, 'L', locale);
  return formatVolume(ml, unit, locale);
}

export function formatDurationClock(durationMs: number, useCeil = false): string {
  const safeMs = Math.max(0, durationMs);
  const totalSeconds = useCeil ? Math.ceil(safeMs / 1000) : Math.floor(safeMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

export function formatDurationHuman(durationMs: number): string {
  const totalSec = Math.round(Math.max(0, durationMs) / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  if (m > 0 && s > 0) return `${m}m ${s}s`;
  if (m > 0) return `${m} min`;
  return `${s}s`;
}
