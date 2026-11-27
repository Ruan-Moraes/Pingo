import type { ActivityLevel, BiologicalSex } from '@/entities/user-profile';

/**
 * Scientific Hydration Calculator (`RF-HID-002`, `RF-HID-013`, `RN-009`, `RN-010`, `RN-011`).
 *
 * Grounded in:
 * - EFSA (2010) & NAM/IOM (2004): Total Water Intake includes ~20% moisture from solid food
 *   and ~80% from direct fluids (water & beverages).
 * - ACSM Position Stand: Exercise fluid replacement proportional to active workout duration.
 */

export interface HydrationCalculationInput {
  weightGrams: number | null;
  biologicalSex: BiologicalSex;
  birthYear: number | null;
  currentYear?: number;
  activityLevel: ActivityLevel;
}

export interface HydrationCalculationResult {
  usedWeightFallback: boolean;
  totalWaterIntakeMl: number;
  solidFoodDeductionMl: number;
  routineAdjustmentMl: number;
  suggestedFluidGoalMl: number;
  referenceRangeMinMl: number;
  referenceRangeMaxMl: number;
}

const MIN_SAFE_BASAL_GOAL_ML = 1_200;
const MAX_SAFE_BASAL_GOAL_ML = 4_500;

function roundToNearest50(value: number): number {
  return Math.round(value / 50) * 50;
}

export function calculateScientificHydrationGoal(
  input: HydrationCalculationInput,
): HydrationCalculationResult {
  const currentYear = input.currentYear ?? new Date().getFullYear();
  const age =
    input.birthYear && input.birthYear >= 1900 && input.birthYear <= currentYear
      ? currentYear - input.birthYear
      : null;

  const routineAdjMap: Record<ActivityLevel, number> = {
    SEDENTARY: 0,
    LIGHT: 200,
    MODERATE: 400,
    VERY_ACTIVE: 600,
  };
  const routineAdjustmentMl = routineAdjMap[input.activityLevel] ?? 200;

  // Fallback when user chose not to enter body weight (`RN-009` item 5: EFSA/NAM midpoint)
  if (!input.weightGrams || input.weightGrams <= 0) {
    const baseTotal =
      input.biologicalSex === 'MALE'
        ? 2_750
        : input.biologicalSex === 'FEMALE'
          ? 2_250
          : 2_500;
    const fluidFromDiet = Math.round(baseTotal * 0.8);
    const suggested = Math.max(
      MIN_SAFE_BASAL_GOAL_ML,
      Math.min(MAX_SAFE_BASAL_GOAL_ML, roundToNearest50(fluidFromDiet + routineAdjustmentMl)),
    );
    return {
      usedWeightFallback: true,
      totalWaterIntakeMl: baseTotal,
      solidFoodDeductionMl: baseTotal - fluidFromDiet,
      routineAdjustmentMl,
      suggestedFluidGoalMl: suggested,
      referenceRangeMinMl: Math.max(MIN_SAFE_BASAL_GOAL_ML, suggested - 300),
      referenceRangeMaxMl: Math.min(MAX_SAFE_BASAL_GOAL_ML, suggested + 400),
    };
  }

  const weightKg = input.weightGrams / 1000;

  // Age-stratified total water rate (ml/kg/day)
  let totalRateMlPerKg = 33;
  if (age != null) {
    if (age <= 30) totalRateMlPerKg = 35;
    else if (age <= 54) totalRateMlPerKg = 33;
    else if (age <= 65) totalRateMlPerKg = 30;
    else totalRateMlPerKg = 28;
  }

  const sexFactor =
    input.biologicalSex === 'MALE'
      ? 1.05
      : input.biologicalSex === 'FEMALE'
        ? 0.95
        : 1.0;

  const totalWaterIntakeMl = Math.round(weightKg * totalRateMlPerKg * sexFactor);
  const directFluidsBaseMl = Math.round(totalWaterIntakeMl * 0.8); // 80% beverages, 20% food
  const solidFoodDeductionMl = totalWaterIntakeMl - directFluidsBaseMl;

  const unclamped = roundToNearest50(directFluidsBaseMl + routineAdjustmentMl);
  const suggestedFluidGoalMl = Math.max(
    MIN_SAFE_BASAL_GOAL_ML,
    Math.min(MAX_SAFE_BASAL_GOAL_ML, unclamped),
  );

  return {
    usedWeightFallback: false,
    totalWaterIntakeMl,
    solidFoodDeductionMl,
    routineAdjustmentMl,
    suggestedFluidGoalMl,
    referenceRangeMinMl: Math.max(MIN_SAFE_BASAL_GOAL_ML, roundToNearest50(suggestedFluidGoalMl * 0.85)),
    referenceRangeMaxMl: Math.min(MAX_SAFE_BASAL_GOAL_ML, roundToNearest50(suggestedFluidGoalMl * 1.15)),
  };
}

/**
 * ACSM Exercise Rehydration Bonus (`RN-011`, `RF-HID-013`).
 * Returns `0` for trivial sessions `< 10 minutes`.
 */
export function calculateWorkoutHydrationBonusMl(
  effectiveActiveMs: number,
  sweatRateMlPerHour = 600,
): number {
  const activeMinutes = effectiveActiveMs / 60_000;
  if (activeMinutes < 10) return 0;
  const safeRate = Math.max(300, Math.min(1_500, sweatRateMlPerHour));
  const rawBonus = (activeMinutes / 60) * safeRate;
  return Math.max(50, roundToNearest50(rawBonus));
}
