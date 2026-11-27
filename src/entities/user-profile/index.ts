import { getDb, type SqlDatabasePort } from '@/shared/db/client';
import type { DayRolloverMode } from '@/shared/lib/logicalDate';
import type { WeightUnit } from '@/shared/lib/units';

export type BiologicalSex = 'MALE' | 'FEMALE' | 'UNSPECIFIED';
export type ActivityLevel = 'SEDENTARY' | 'LIGHT' | 'MODERATE' | 'VERY_ACTIVE';

export interface UserProfile {
  displayName: string | null;
  biologicalSex: BiologicalSex;
  weightGrams: number | null;
  weightOriginalVal: number | null;
  weightOriginalUnit: WeightUnit | null;
  birthYear: number | null;
  activityLevel: ActivityLevel;
  wakeTimeMin: number;
  sleepTimeMin: number;
  dayRolloverMode: DayRolloverMode;
  updatedAt: string;
}

interface UserProfileRow {
  display_name: string | null;
  biological_sex: BiologicalSex;
  weight_g: number | null;
  weight_original_val: number | null;
  weight_original_unit: WeightUnit | null;
  birth_year: number | null;
  activity_level: ActivityLevel;
  wake_time_min: number;
  sleep_time_min: number;
  day_rollover_mode: DayRolloverMode;
  updated_at: string;
}

export function getUserProfile(db: SqlDatabasePort = getDb()): UserProfile {
  const row = db.getFirstSync<UserProfileRow>('SELECT * FROM user_profile WHERE id = 1;');
  if (!row) {
    return {
      displayName: null,
      biologicalSex: 'UNSPECIFIED',
      weightGrams: null,
      weightOriginalVal: null,
      weightOriginalUnit: null,
      birthYear: null,
      activityLevel: 'LIGHT',
      wakeTimeMin: 420,
      sleepTimeMin: 1380,
      dayRolloverMode: 'AUTO_SLEEP',
      updatedAt: new Date().toISOString(),
    };
  }
  return {
    displayName: row.display_name,
    biologicalSex: row.biological_sex,
    weightGrams: row.weight_g,
    weightOriginalVal: row.weight_original_val,
    weightOriginalUnit: row.weight_original_unit,
    birthYear: row.birth_year,
    activityLevel: row.activity_level,
    wakeTimeMin: row.wake_time_min,
    sleepTimeMin: row.sleep_time_min,
    dayRolloverMode: row.day_rollover_mode,
    updatedAt: row.updated_at,
  };
}

export function updateUserProfile(
  patch: Partial<Omit<UserProfile, 'updatedAt'>>,
  db: SqlDatabasePort = getDb(),
): UserProfile {
  const current = getUserProfile(db);
  const next: UserProfile = {
    ...current,
    ...patch,
    updatedAt: new Date().toISOString(),
  };

  db.runSync(
    `UPDATE user_profile
     SET display_name = ?,
         biological_sex = ?,
         weight_g = ?,
         weight_original_val = ?,
         weight_original_unit = ?,
         birth_year = ?,
         activity_level = ?,
         wake_time_min = ?,
         sleep_time_min = ?,
         day_rollover_mode = ?,
         updated_at = ?
     WHERE id = 1;`,
    [
      next.displayName,
      next.biologicalSex,
      next.weightGrams,
      next.weightOriginalVal,
      next.weightOriginalUnit,
      next.birthYear,
      next.activityLevel,
      next.wakeTimeMin,
      next.sleepTimeMin,
      next.dayRolloverMode,
      next.updatedAt,
    ],
  );

  return next;
}
