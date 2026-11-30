import { getDb, type SqlDatabasePort } from '@/shared/db/client';
import type { LocaleMode } from '@/shared/i18n';
import { KV_KEYS, kvStore } from '@/shared/lib/kvStore';
import type { VolumeUnit, WeightUnit } from '@/shared/lib/units';
import type { ThemeMode } from '@/shared/theme/tokens';

export type SoundPackId = 'whistle' | 'bell' | 'soft' | 'beep' | 'mute';
export type BlockEndBehavior = 'AUTO' | 'MANUAL_CONFIRM';
export type MusicCoexistenceMode = 'DUCK' | 'MIX' | 'VIBRATE_ONLY';
export type ReminderStrategy = 'ADAPTIVE' | 'FIXED_INTERVAL' | 'CUSTOM_TIMES';
export type WorkoutHydrationMode = 'SUPPRESS_WORK' | 'ALLOW_ALL';
export type PostWorkoutBonusMode = 'ASK' | 'AUTO' | 'OFF';

export interface TtsEventsMask {
  prep: boolean;
  work: boolean;
  rest: boolean;
  transition: boolean;
  complete: boolean;
  warnings: boolean;
}

export interface QuietHoursRange {
  startHm: string;
  endHm: string;
}

export interface AppSettings {
  localeMode: LocaleMode;
  weightUnit: WeightUnit;
  volumeUnit: VolumeUnit;
  firstDayOfWeek: 0 | 1;
  themeMode: ThemeMode;
  paletteId: string;
  customPrimaryHex: string | null;
  customAccentHex: string | null;
  customHydrationHex: string | null;
  timerPrepHex: string | null;
  timerWorkHex: string | null;
  timerRestHex: string | null;
  timerTransitionHex: string | null;
  timerDoneHex: string | null;
  defaultPrepMs: number;
  defaultRestMs: number;
  soundPackId: SoundPackId;
  alertVolume: number;
  vibrationEnabled: boolean;
  keepAwakeEnabled: boolean;
  countdownSeconds: 0 | 3 | 5 | 10;
  blockEndBehavior: BlockEndBehavior;
  musicCoexistenceMode: MusicCoexistenceMode;
  ttsEnabled: boolean;
  ttsVoiceIdentifier: string | null;
  ttsLanguageOverride: string | null;
  ttsSpeechRate: number;
  ttsWarnMarksSec: number[];
  ttsCountdownSpoken: boolean;
  ttsEventsMask: TtsEventsMask;
  remindersEnabled: boolean;
  remindersPausedUntil: string | null;
  reminderStrategy: ReminderStrategy;
  reminderIntervalMin: number;
  reminderCustomTimes: string[];
  reminderActiveDaysMask: number;
  quietHours: QuietHoursRange[];
  stopWhenGoalMet: boolean;
  /** Minutes before sleep time after which no water is suggested (0 = off). */
  bedtimeCutoffMin: number;
  reminderSoundId: string;
  reminderCustomMessage: string | null;
  workoutHydrationMode: WorkoutHydrationMode;
  postWorkoutBonusMode: PostWorkoutBonusMode;
  sweatRateMlPerHour: number;
  prePostWorkoutReminders: boolean;
  beverageTypesEnabled: boolean;
  onboardingCompleted: boolean;
  lastBackupAt: string | null;
  updatedAt: string;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  localeMode: 'SYSTEM',
  weightUnit: 'kg',
  volumeUnit: 'ml',
  firstDayOfWeek: 1,
  themeMode: 'SYSTEM',
  paletteId: 'hydro_cobalt',
  customPrimaryHex: null,
  customAccentHex: null,
  customHydrationHex: null,
  timerPrepHex: null,
  timerWorkHex: null,
  timerRestHex: null,
  timerTransitionHex: null,
  timerDoneHex: null,
  defaultPrepMs: 10_000,
  defaultRestMs: 15_000,
  soundPackId: 'whistle',
  alertVolume: 0.85,
  vibrationEnabled: true,
  keepAwakeEnabled: true,
  countdownSeconds: 3,
  blockEndBehavior: 'AUTO',
  musicCoexistenceMode: 'DUCK',
  ttsEnabled: true,
  ttsVoiceIdentifier: null,
  ttsLanguageOverride: null,
  ttsSpeechRate: 1.0,
  ttsWarnMarksSec: [30, 10],
  ttsCountdownSpoken: true,
  ttsEventsMask: {
    prep: true,
    work: true,
    rest: true,
    transition: true,
    complete: true,
    warnings: true,
  },
  remindersEnabled: true,
  remindersPausedUntil: null,
  reminderStrategy: 'ADAPTIVE',
  reminderIntervalMin: 90,
  reminderCustomTimes: ['08:30', '10:30', '13:00', '15:30', '18:00', '20:30'],
  reminderActiveDaysMask: 127,
  quietHours: [],
  stopWhenGoalMet: true,
  bedtimeCutoffMin: 120,
  reminderSoundId: 'droplet',
  reminderCustomMessage: null,
  workoutHydrationMode: 'SUPPRESS_WORK',
  postWorkoutBonusMode: 'ASK',
  sweatRateMlPerHour: 600,
  prePostWorkoutReminders: false,
  beverageTypesEnabled: false,
  onboardingCompleted: false,
  lastBackupAt: null,
  updatedAt: new Date(0).toISOString(),
};

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function getAppSettings(db: SqlDatabasePort = getDb()): AppSettings {
  const row = db.getFirstSync<Record<string, unknown>>(
    'SELECT * FROM app_settings WHERE id = 1;',
  );
  if (!row) return { ...DEFAULT_APP_SETTINGS };

  return {
    localeMode: (row.locale_mode as LocaleMode) ?? 'SYSTEM',
    weightUnit: (row.weight_unit as WeightUnit) ?? 'kg',
    volumeUnit: (row.volume_unit as VolumeUnit) ?? 'ml',
    firstDayOfWeek: Number(row.first_day_of_week ?? 1) === 0 ? 0 : 1,
    themeMode: (row.theme_mode as ThemeMode) ?? 'SYSTEM',
    paletteId: (row.palette_id as string) ?? 'hydro_cobalt',
    customPrimaryHex: (row.custom_primary_hex as string | null) ?? null,
    customAccentHex: (row.custom_accent_hex as string | null) ?? null,
    customHydrationHex: (row.custom_hydration_hex as string | null) ?? null,
    timerPrepHex: (row.timer_prep_hex as string | null) ?? null,
    timerWorkHex: (row.timer_work_hex as string | null) ?? null,
    timerRestHex: (row.timer_rest_hex as string | null) ?? null,
    timerTransitionHex: (row.timer_transition_hex as string | null) ?? null,
    timerDoneHex: (row.timer_done_hex as string | null) ?? null,
    defaultPrepMs: Number(row.default_prep_ms ?? 10_000),
    defaultRestMs: Number(row.default_rest_ms ?? 15_000),
    soundPackId: (row.sound_pack_id as SoundPackId) ?? 'whistle',
    alertVolume: Number(row.alert_volume ?? 0.85),
    vibrationEnabled: Boolean(row.vibration_enabled),
    keepAwakeEnabled: Boolean(row.keep_awake_enabled),
    countdownSeconds: ([0, 3, 5, 10].includes(Number(row.countdown_seconds))
      ? Number(row.countdown_seconds)
      : 3) as 0 | 3 | 5 | 10,
    blockEndBehavior: (row.block_end_behavior as BlockEndBehavior) ?? 'AUTO',
    musicCoexistenceMode: (row.music_coexistence_mode as MusicCoexistenceMode) ?? 'DUCK',
    ttsEnabled: Boolean(row.tts_enabled),
    ttsVoiceIdentifier: (row.tts_voice_identifier as string | null) ?? null,
    ttsLanguageOverride: (row.tts_language_override as string | null) ?? null,
    ttsSpeechRate: Number(row.tts_speech_rate ?? 1.0),
    ttsWarnMarksSec: safeJsonParse<number[]>(row.tts_warn_marks_json as string, [30, 10]),
    ttsCountdownSpoken: Boolean(row.tts_countdown_spoken),
    ttsEventsMask: safeJsonParse<TtsEventsMask>(
      row.tts_events_mask_json as string,
      DEFAULT_APP_SETTINGS.ttsEventsMask,
    ),
    remindersEnabled: Boolean(row.reminders_enabled),
    remindersPausedUntil: (row.reminders_paused_until as string | null) ?? null,
    reminderStrategy: (row.reminder_strategy as ReminderStrategy) ?? 'ADAPTIVE',
    reminderIntervalMin: Number(row.reminder_interval_min ?? 90),
    reminderCustomTimes: safeJsonParse<string[]>(
      row.reminder_custom_times_json as string,
      DEFAULT_APP_SETTINGS.reminderCustomTimes,
    ),
    reminderActiveDaysMask: Number(row.reminder_active_days_mask ?? 127),
    quietHours: safeJsonParse<QuietHoursRange[]>(row.quiet_hours_json as string, []),
    stopWhenGoalMet: Boolean(row.stop_when_goal_met),
    bedtimeCutoffMin: Number(row.bedtime_cutoff_min ?? 120),
    reminderSoundId: (row.reminder_sound_id as string) ?? 'droplet',
    reminderCustomMessage: (row.reminder_custom_message as string | null) ?? null,
    workoutHydrationMode: (row.workout_hydration_mode as WorkoutHydrationMode) ?? 'SUPPRESS_WORK',
    postWorkoutBonusMode: (row.post_workout_bonus_mode as PostWorkoutBonusMode) ?? 'ASK',
    sweatRateMlPerHour: Number(row.sweat_rate_ml_per_hour ?? 600),
    prePostWorkoutReminders: Boolean(row.pre_post_workout_reminders),
    beverageTypesEnabled: Boolean(row.beverage_types_enabled),
    onboardingCompleted: Boolean(row.onboarding_completed),
    lastBackupAt: (row.last_backup_at as string | null) ?? null,
    updatedAt: (row.updated_at as string) ?? new Date().toISOString(),
  };
}

export function updateAppSettings(
  patch: Partial<Omit<AppSettings, 'updatedAt'>>,
  db: SqlDatabasePort = getDb(),
): AppSettings {
  const current = getAppSettings(db);
  const next: AppSettings = {
    ...current,
    ...patch,
    updatedAt: new Date().toISOString(),
  };

  db.runSync(
    `UPDATE app_settings
     SET locale_mode = ?,
         weight_unit = ?,
         volume_unit = ?,
         first_day_of_week = ?,
         theme_mode = ?,
         palette_id = ?,
         custom_primary_hex = ?,
         custom_accent_hex = ?,
         custom_hydration_hex = ?,
         timer_prep_hex = ?,
         timer_work_hex = ?,
         timer_rest_hex = ?,
         timer_transition_hex = ?,
         timer_done_hex = ?,
         default_prep_ms = ?,
         default_rest_ms = ?,
         sound_pack_id = ?,
         alert_volume = ?,
         vibration_enabled = ?,
         keep_awake_enabled = ?,
         countdown_seconds = ?,
         block_end_behavior = ?,
         music_coexistence_mode = ?,
         tts_enabled = ?,
         tts_voice_identifier = ?,
         tts_language_override = ?,
         tts_speech_rate = ?,
         tts_warn_marks_json = ?,
         tts_countdown_spoken = ?,
         tts_events_mask_json = ?,
         reminders_enabled = ?,
         reminders_paused_until = ?,
         reminder_strategy = ?,
         reminder_interval_min = ?,
         reminder_custom_times_json = ?,
         reminder_active_days_mask = ?,
         quiet_hours_json = ?,
         stop_when_goal_met = ?,
         bedtime_cutoff_min = ?,
         reminder_sound_id = ?,
         reminder_custom_message = ?,
         workout_hydration_mode = ?,
         post_workout_bonus_mode = ?,
         sweat_rate_ml_per_hour = ?,
         pre_post_workout_reminders = ?,
         beverage_types_enabled = ?,
         onboarding_completed = ?,
         last_backup_at = ?,
         updated_at = ?
     WHERE id = 1;`,
    [
      next.localeMode,
      next.weightUnit,
      next.volumeUnit,
      next.firstDayOfWeek,
      next.themeMode,
      next.paletteId,
      next.customPrimaryHex,
      next.customAccentHex,
      next.customHydrationHex,
      next.timerPrepHex,
      next.timerWorkHex,
      next.timerRestHex,
      next.timerTransitionHex,
      next.timerDoneHex,
      next.defaultPrepMs,
      next.defaultRestMs,
      next.soundPackId,
      next.alertVolume,
      next.vibrationEnabled ? 1 : 0,
      next.keepAwakeEnabled ? 1 : 0,
      next.countdownSeconds,
      next.blockEndBehavior,
      next.musicCoexistenceMode,
      next.ttsEnabled ? 1 : 0,
      next.ttsVoiceIdentifier,
      next.ttsLanguageOverride,
      next.ttsSpeechRate,
      JSON.stringify(next.ttsWarnMarksSec),
      next.ttsCountdownSpoken ? 1 : 0,
      JSON.stringify(next.ttsEventsMask),
      next.remindersEnabled ? 1 : 0,
      next.remindersPausedUntil,
      next.reminderStrategy,
      next.reminderIntervalMin,
      JSON.stringify(next.reminderCustomTimes),
      next.reminderActiveDaysMask,
      JSON.stringify(next.quietHours),
      next.stopWhenGoalMet ? 1 : 0,
      next.bedtimeCutoffMin,
      next.reminderSoundId,
      next.reminderCustomMessage,
      next.workoutHydrationMode,
      next.postWorkoutBonusMode,
      next.sweatRateMlPerHour,
      next.prePostWorkoutReminders ? 1 : 0,
      next.beverageTypesEnabled ? 1 : 0,
      next.onboardingCompleted ? 1 : 0,
      next.lastBackupAt,
      next.updatedAt,
    ],
  );

  kvStore.setJson(KV_KEYS.BOOT_PREFS, {
    themeMode: next.themeMode,
    paletteId: next.paletteId,
    localeMode: next.localeMode,
    onboardingCompleted: next.onboardingCompleted,
  });

  return next;
}

export function restoreDefaultAppSettings(db: SqlDatabasePort = getDb()): AppSettings {
  const current = getAppSettings(db);
  return updateAppSettings(
    {
      ...DEFAULT_APP_SETTINGS,
      onboardingCompleted: current.onboardingCompleted,
      lastBackupAt: current.lastBackupAt,
    },
    db,
  );
}
