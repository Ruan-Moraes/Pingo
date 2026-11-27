import { getAppSettings, type AppSettings } from '@/entities/app-settings';
import { computeStreaks, type StreaksSummary } from '@/entities/goal';
import {
  getActiveContainers,
  getHydrationProgressForDate,
  type DailyHydrationProgress,
  type HydrationContainer,
} from '@/entities/hydration-log';
import { getUserProfile, type UserProfile } from '@/entities/user-profile';
import { nextRolloverDate, syncHydroWidget, type HydroWidgetState } from '@/features/home-screen-widget';
import {
  reconcileHydrationNotifications,
  type HydrationReconcileResult,
} from '@/features/schedule-hydration-reminders';
import { resolveEffectiveLocale } from '@/shared/i18n';
import { computeRolloverMinute, getLogicalDateKey } from '@/shared/lib/logicalDate';
import { isRemindersPaused } from '@/shared/lib/reminders';
import { isValidHexColor, PALETTE_PRESETS } from '@/shared/theme/tokens';

export interface HydrationSurfacesInput {
  profile?: UserProfile;
  settings?: AppSettings;
  locale?: string;
  suppressUntilEpochMs?: number | null;
  /** Skip the widget debounce (background task: the process may die right after). */
  immediateWidget?: boolean;
  /**
   * Today's data the caller already read (the store, right after `refreshAll`). Used only when it is for
   * the current logical day; otherwise everything is read from SQLite as before.
   */
  today?: {
    logicalDate: string;
    progress: DailyHydrationProgress;
    streaks: StreaksSummary;
    containers: HydrationContainer[];
  };
}

function waterColors(settings: AppSettings): { light: string; dark: string } {
  if (settings.customHydrationHex && isValidHexColor(settings.customHydrationHex)) {
    return { light: settings.customHydrationHex, dark: settings.customHydrationHex };
  }
  const preset = PALETTE_PRESETS.find((p) => p.id === settings.paletteId) ?? PALETTE_PRESETS[0]!;
  return { light: preset.light.hydration, dark: preset.dark.hydration };
}

/**
 * Re-plans the water reminders and pushes the result to the home-screen widget, in one place.
 * Reads straight from SQLite when no store values are passed, so the Android background task can
 * use it too (`RN-016`).
 */
export async function refreshHydrationSurfaces(
  input: HydrationSurfacesInput = {},
): Promise<HydrationReconcileResult> {
  const profile = input.profile ?? getUserProfile();
  const settings = input.settings ?? getAppSettings();
  const locale = input.locale ?? resolveEffectiveLocale(settings.localeMode);

  const todayKey = getLogicalDateKey(new Date(), profile.wakeTimeMin, profile.sleepTimeMin, profile.dayRolloverMode);
  let known = input.today?.logicalDate === todayKey ? input.today : undefined;
  if (!known) {
    // Background task or another day: read today once here and share it with the reminders and the widget.
    try {
      known = {
        logicalDate: todayKey,
        progress: getHydrationProgressForDate(todayKey),
        streaks: computeStreaks(todayKey),
        containers: getActiveContainers(),
      };
    } catch {
      known = undefined; // the reminder planner reads it again (and the widget is best-effort)
    }
  }

  const result = await reconcileHydrationNotifications({
    profile,
    settings,
    locale,
    suppressUntilEpochMs: input.suppressUntilEpochMs,
    today: known ? { logicalDate: known.logicalDate, progress: known.progress, containers: known.containers } : undefined,
  });

  try {
    const now = new Date();
    // One read per refresh: reuse what the caller passed (or what was just read) instead of re-querying.
    const progress = known?.progress ?? getHydrationProgressForDate(todayKey);
    const streaks = known?.streaks ?? computeStreaks(todayKey);
    const colors = waterColors(settings);
    // Planned but not scheduled means the OS permission is missing: don't promise a reminder.
    const remindersLive = settings.remindersEnabled && (result.scheduledCount > 0 || result.upcoming.length === 0);
    const state: HydroWidgetState = {
      consumedMl: progress.consumedEffectiveMl,
      goalMl: progress.totalGoalMl,
      baseGoalMl: progress.baseGoalMl,
      streakDays: streaks.hydrationCurrentStreak,
      remindersEnabled: remindersLive,
      remindersPaused: isRemindersPaused(settings.remindersPausedUntil),
      volumeUnit: settings.volumeUnit,
      locale,
      waterLightHex: colors.light,
      waterDarkHex: colors.dark,
    };
    const rolloverAt = nextRolloverDate(
      computeRolloverMinute(profile.wakeTimeMin, profile.sleepTimeMin, profile.dayRolloverMode),
      now,
    );
    syncHydroWidget(state, remindersLive ? result.upcoming : [], rolloverAt, {
      immediate: input.immediateWidget,
    });
  } catch {
    // The widget is best-effort; reminders above are what matter.
  }

  return result;
}
