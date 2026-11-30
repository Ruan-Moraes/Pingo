/**
 * Versioned SQLite Schema & Migrations (`14-modelagem-de-dados.md`, `RNF-012`, `RNF-016`).
 */

export const CURRENT_DB_SCHEMA_VERSION = 3;

/** Most cups that can be quick-log buttons on a water reminder (Android shows at most 3 buttons). */
export const MAX_NOTIFICATION_CONTAINERS = 3;

/**
 * Marks the first two active cups as notification buttons, which is what reminders offered before the
 * per-cup option existed. Used by migration 2 and when restoring a backup made before it.
 */
export const BACKFILL_NOTIFICATION_CONTAINERS_SQL = `
  UPDATE hydration_containers SET show_in_notifications = 1
  WHERE id IN (
    SELECT id FROM hydration_containers WHERE archived_at IS NULL ORDER BY sort_order ASC LIMIT 2
  );
`;

export interface SqlMigration {
  version: number;
  name: string;
  upSql: string;
}

export const MIGRATIONS: readonly SqlMigration[] = [
  {
    version: 1,
    name: '0001_initial_hydrotempo_schema',
    upSql: `
      CREATE TABLE IF NOT EXISTS user_profile (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        display_name TEXT,
        biological_sex TEXT NOT NULL DEFAULT 'UNSPECIFIED',
        weight_g INTEGER,
        weight_original_val REAL,
        weight_original_unit TEXT,
        birth_year INTEGER,
        activity_level TEXT NOT NULL DEFAULT 'LIGHT',
        wake_time_min INTEGER NOT NULL DEFAULT 420,
        sleep_time_min INTEGER NOT NULL DEFAULT 1380,
        day_rollover_mode TEXT NOT NULL DEFAULT 'AUTO_SLEEP',
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS app_settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        locale_mode TEXT NOT NULL DEFAULT 'SYSTEM',
        weight_unit TEXT NOT NULL DEFAULT 'kg',
        volume_unit TEXT NOT NULL DEFAULT 'ml',
        first_day_of_week INTEGER NOT NULL DEFAULT 1,
        theme_mode TEXT NOT NULL DEFAULT 'SYSTEM',
        palette_id TEXT NOT NULL DEFAULT 'hydro_cobalt',
        custom_primary_hex TEXT,
        custom_accent_hex TEXT,
        custom_hydration_hex TEXT,
        timer_prep_hex TEXT,
        timer_work_hex TEXT,
        timer_rest_hex TEXT,
        timer_transition_hex TEXT,
        timer_done_hex TEXT,
        default_prep_ms INTEGER NOT NULL DEFAULT 10000,
        default_rest_ms INTEGER NOT NULL DEFAULT 15000,
        sound_pack_id TEXT NOT NULL DEFAULT 'whistle',
        alert_volume REAL NOT NULL DEFAULT 0.85,
        vibration_enabled INTEGER NOT NULL DEFAULT 1,
        keep_awake_enabled INTEGER NOT NULL DEFAULT 1,
        countdown_seconds INTEGER NOT NULL DEFAULT 3,
        block_end_behavior TEXT NOT NULL DEFAULT 'AUTO',
        music_coexistence_mode TEXT NOT NULL DEFAULT 'DUCK',
        tts_enabled INTEGER NOT NULL DEFAULT 1,
        tts_voice_identifier TEXT,
        tts_language_override TEXT,
        tts_speech_rate REAL NOT NULL DEFAULT 1.0,
        tts_warn_marks_json TEXT NOT NULL DEFAULT '[30,10]',
        tts_countdown_spoken INTEGER NOT NULL DEFAULT 1,
        tts_events_mask_json TEXT NOT NULL DEFAULT '{"prep":true,"work":true,"rest":true,"transition":true,"complete":true,"warnings":true}',
        reminders_enabled INTEGER NOT NULL DEFAULT 1,
        reminders_paused_until TEXT,
        reminder_strategy TEXT NOT NULL DEFAULT 'ADAPTIVE',
        reminder_interval_min INTEGER NOT NULL DEFAULT 90,
        reminder_custom_times_json TEXT NOT NULL DEFAULT '["08:30","10:30","13:00","15:30","18:00","20:30"]',
        reminder_active_days_mask INTEGER NOT NULL DEFAULT 127,
        quiet_hours_json TEXT NOT NULL DEFAULT '[]',
        stop_when_goal_met INTEGER NOT NULL DEFAULT 1,
        reminder_sound_id TEXT NOT NULL DEFAULT 'droplet',
        reminder_custom_message TEXT,
        workout_hydration_mode TEXT NOT NULL DEFAULT 'SUPPRESS_WORK',
        post_workout_bonus_mode TEXT NOT NULL DEFAULT 'ASK',
        sweat_rate_ml_per_hour INTEGER NOT NULL DEFAULT 600,
        pre_post_workout_reminders INTEGER NOT NULL DEFAULT 0,
        beverage_types_enabled INTEGER NOT NULL DEFAULT 0,
        onboarding_completed INTEGER NOT NULL DEFAULT 0,
        last_backup_at TEXT,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS workouts (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'HIIT',
        notes TEXT,
        is_favorite INTEGER NOT NULL DEFAULT 0,
        is_template INTEGER NOT NULL DEFAULT 0,
        sort_order INTEGER NOT NULL DEFAULT 0,
        cached_total_duration_ms INTEGER NOT NULL DEFAULT 0,
        overrides_json TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );

      CREATE TABLE IF NOT EXISTS workout_blocks (
        id TEXT PRIMARY KEY NOT NULL,
        workout_id TEXT NOT NULL REFERENCES workouts(id) ON DELETE CASCADE,
        sort_order INTEGER NOT NULL DEFAULT 0,
        name TEXT NOT NULL,
        block_mode TEXT NOT NULL DEFAULT 'INTERVAL',
        prep_duration_ms INTEGER NOT NULL DEFAULT 10000,
        work_duration_ms INTEGER NOT NULL DEFAULT 30000,
        rest_duration_ms INTEGER NOT NULL DEFAULT 15000,
        sets_count INTEGER NOT NULL DEFAULT 1,
        cycles_count INTEGER NOT NULL DEFAULT 1,
        cycle_rest_duration_ms INTEGER NOT NULL DEFAULT 0,
        block_rest_duration_ms INTEGER NOT NULL DEFAULT 0,
        overrides_json TEXT
      );

      CREATE TABLE IF NOT EXISTS workout_block_exercises (
        id TEXT PRIMARY KEY NOT NULL,
        block_id TEXT NOT NULL REFERENCES workout_blocks(id) ON DELETE CASCADE,
        set_order INTEGER NOT NULL DEFAULT 0,
        exercise_name TEXT NOT NULL,
        custom_work_duration_ms INTEGER
      );

      CREATE TABLE IF NOT EXISTS workout_sessions (
        id TEXT PRIMARY KEY NOT NULL,
        workout_id TEXT REFERENCES workouts(id) ON DELETE SET NULL,
        is_quick_timer INTEGER NOT NULL DEFAULT 0,
        quick_timer_mode TEXT,
        workout_name_snapshot TEXT NOT NULL,
        category_snapshot TEXT NOT NULL DEFAULT 'HIIT',
        structure_snapshot_json TEXT NOT NULL DEFAULT '[]',
        logical_date TEXT NOT NULL,
        started_at TEXT NOT NULL,
        ended_at TEXT NOT NULL,
        timezone_offset_min INTEGER NOT NULL DEFAULT 0,
        planned_duration_ms INTEGER NOT NULL DEFAULT 0,
        effective_active_ms INTEGER NOT NULL DEFAULT 0,
        total_paused_ms INTEGER NOT NULL DEFAULT 0,
        completed_blocks INTEGER NOT NULL DEFAULT 0,
        total_blocks INTEGER NOT NULL DEFAULT 1,
        completed_sets INTEGER NOT NULL DEFAULT 0,
        total_sets INTEGER NOT NULL DEFAULT 1,
        status TEXT NOT NULL,
        counted_for_goal INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS hydration_containers (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        icon_key TEXT NOT NULL DEFAULT 'cup',
        color_hex TEXT NOT NULL DEFAULT '#0284C7',
        capacity_ml INTEGER NOT NULL,
        original_value REAL NOT NULL,
        original_unit TEXT NOT NULL DEFAULT 'ml',
        default_beverage_type TEXT NOT NULL DEFAULT 'WATER',
        hydration_factor REAL NOT NULL DEFAULT 1.0,
        is_workout_default INTEGER NOT NULL DEFAULT 0,
        sort_order INTEGER NOT NULL DEFAULT 0,
        archived_at TEXT
      );

      CREATE TABLE IF NOT EXISTS hydration_logs (
        id TEXT PRIMARY KEY NOT NULL,
        logical_date TEXT NOT NULL,
        logged_at TEXT NOT NULL,
        timezone_offset_min INTEGER NOT NULL DEFAULT 0,
        container_id TEXT REFERENCES hydration_containers(id) ON DELETE SET NULL,
        container_name_snapshot TEXT,
        workout_session_id TEXT REFERENCES workout_sessions(id) ON DELETE SET NULL,
        beverage_type TEXT NOT NULL DEFAULT 'WATER',
        volume_ml INTEGER NOT NULL,
        hydration_factor REAL NOT NULL DEFAULT 1.0,
        effective_ml INTEGER NOT NULL,
        original_value REAL NOT NULL,
        original_unit TEXT NOT NULL DEFAULT 'ml',
        source TEXT NOT NULL DEFAULT 'APP_QUICK'
      );

      CREATE TABLE IF NOT EXISTS hydration_goals (
        id TEXT PRIMARY KEY NOT NULL,
        effective_from_date TEXT NOT NULL UNIQUE,
        base_goal_ml INTEGER NOT NULL,
        goal_mode TEXT NOT NULL DEFAULT 'CALCULATED',
        original_value REAL NOT NULL,
        original_unit TEXT NOT NULL DEFAULT 'ml',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS workout_goals (
        id TEXT PRIMARY KEY NOT NULL,
        effective_from_date TEXT NOT NULL UNIQUE,
        goal_type TEXT NOT NULL DEFAULT 'WEEKLY_SESSIONS',
        target_value INTEGER NOT NULL DEFAULT 4,
        planned_days_mask INTEGER,
        completion_criteria TEXT NOT NULL DEFAULT 'PCT_80',
        min_valid_minutes INTEGER NOT NULL DEFAULT 15,
        rest_days_mask INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS daily_summaries (
        logical_date TEXT PRIMARY KEY NOT NULL,
        hydration_base_goal_ml INTEGER NOT NULL,
        hydration_workout_bonus_ml INTEGER NOT NULL DEFAULT 0,
        hydration_consumed_ml INTEGER NOT NULL DEFAULT 0,
        hydration_goal_met INTEGER NOT NULL DEFAULT 0,
        workout_sessions_count INTEGER NOT NULL DEFAULT 0,
        workout_valid_sessions_count INTEGER NOT NULL DEFAULT 0,
        workout_active_ms INTEGER NOT NULL DEFAULT 0,
        workout_goal_snapshot_json TEXT NOT NULL DEFAULT '{}',
        workout_day_status TEXT NOT NULL DEFAULT 'NONE',
        is_manual_rest_day INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_workouts_active_order ON workouts (deleted_at, is_favorite DESC, sort_order ASC);
      CREATE INDEX IF NOT EXISTS idx_workout_blocks_workout_order ON workout_blocks (workout_id, sort_order ASC);
      CREATE INDEX IF NOT EXISTS idx_workout_sessions_logical_date ON workout_sessions (logical_date DESC, started_at DESC);
      CREATE INDEX IF NOT EXISTS idx_workout_sessions_workout_id ON workout_sessions (workout_id, started_at DESC);
      CREATE INDEX IF NOT EXISTS idx_hydration_logs_logical_date ON hydration_logs (logical_date DESC, logged_at DESC);
      CREATE INDEX IF NOT EXISTS idx_hydration_logs_session ON hydration_logs (workout_session_id) WHERE workout_session_id IS NOT NULL;
      CREATE INDEX IF NOT EXISTS idx_hydration_goals_effective ON hydration_goals (effective_from_date DESC);
      CREATE INDEX IF NOT EXISTS idx_workout_goals_effective ON workout_goals (effective_from_date DESC);
    `,
  },
  {
    version: 2,
    name: '0002_container_show_in_notifications',
    upSql: `
      ALTER TABLE hydration_containers ADD COLUMN show_in_notifications INTEGER NOT NULL DEFAULT 0;
      ${BACKFILL_NOTIFICATION_CONTAINERS_SQL}
    `,
  },
  {
    // Focus (Pomodoro) module.
    version: 3,
    name: '0003_focus_module',
    upSql: `
      CREATE TABLE IF NOT EXISTS focus_settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        work_min INTEGER NOT NULL DEFAULT 25,
        short_break_min INTEGER NOT NULL DEFAULT 5,
        long_break_min INTEGER NOT NULL DEFAULT 15,
        long_break_every INTEGER NOT NULL DEFAULT 4,
        auto_start_breaks INTEGER NOT NULL DEFAULT 1,
        auto_start_focus INTEGER NOT NULL DEFAULT 0,
        sound_enabled INTEGER NOT NULL DEFAULT 1,
        vibration_enabled INTEGER NOT NULL DEFAULT 1,
        keep_awake INTEGER NOT NULL DEFAULT 0,
        break_water_prompt INTEGER NOT NULL DEFAULT 1,
        mute_water_reminders INTEGER NOT NULL DEFAULT 1,
        strict_mode INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS focus_goals (
        id TEXT PRIMARY KEY NOT NULL,
        effective_from_date TEXT NOT NULL UNIQUE,
        daily_pomodoros INTEGER NOT NULL DEFAULT 4,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS focus_tasks (
        id TEXT PRIMARY KEY NOT NULL,
        title TEXT NOT NULL,
        color_hex TEXT NOT NULL DEFAULT '#6366F1',
        estimated_pomodoros INTEGER NOT NULL DEFAULT 1,
        completed_pomodoros INTEGER NOT NULL DEFAULT 0,
        is_done INTEGER NOT NULL DEFAULT 0,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        completed_at TEXT
      );

      CREATE TABLE IF NOT EXISTS focus_sessions (
        id TEXT PRIMARY KEY NOT NULL,
        task_id TEXT REFERENCES focus_tasks(id) ON DELETE SET NULL,
        task_title_snapshot TEXT,
        logical_date TEXT NOT NULL,
        kind TEXT NOT NULL DEFAULT 'FOCUS',
        started_at TEXT NOT NULL,
        ended_at TEXT NOT NULL,
        timezone_offset_min INTEGER NOT NULL DEFAULT 0,
        planned_ms INTEGER NOT NULL DEFAULT 0,
        actual_ms INTEGER NOT NULL DEFAULT 0,
        paused_ms INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL,
        interruptions INTEGER NOT NULL DEFAULT 0,
        water_ml_during INTEGER NOT NULL DEFAULT 0,
        source TEXT NOT NULL DEFAULT 'TIMER',
        note TEXT
      );

      CREATE TABLE IF NOT EXISTS focus_companion (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        coins INTEGER NOT NULL DEFAULT 0,
        lifetime_coins INTEGER NOT NULL DEFAULT 0,
        equipped_json TEXT NOT NULL DEFAULT '{}',
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS focus_inventory (
        item_id TEXT PRIMARY KEY NOT NULL,
        acquired_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_focus_sessions_logical_date ON focus_sessions (logical_date DESC, started_at DESC);
      CREATE INDEX IF NOT EXISTS idx_focus_sessions_task ON focus_sessions (task_id) WHERE task_id IS NOT NULL;
      CREATE INDEX IF NOT EXISTS idx_focus_goals_effective ON focus_goals (effective_from_date DESC);
      CREATE INDEX IF NOT EXISTS idx_focus_tasks_order ON focus_tasks (is_done, sort_order ASC);
    `,
  },
  {
    // "Stop drinking before bed": reminders end this many minutes before sleep time (0 = off).
    version: 4,
    name: '0004_bedtime_cutoff',
    upSql: `
      ALTER TABLE app_settings ADD COLUMN bedtime_cutoff_min INTEGER NOT NULL DEFAULT 120;
    `,
  },
] as const;
