import { DEFAULT_APP_SETTINGS } from '@/entities/app-settings';
import {
  compileWorkoutTimeline,
  resolveEffectiveStepConfig,
} from '@/entities/workout';
import { doesSessionCountForGoal } from '@/entities/workout-session';
import { validateAndRestoreBackupJson } from '@/features/backup-restore-data';
import {
  calculateScientificHydrationGoal,
  calculateWorkoutHydrationBonusMl,
} from '@/features/calculate-hydration-goal';
import { WorkoutTimerEngine } from '@/features/run-workout-session/timerEngine';
import {
  computeHydrationReminderTimestamps,
  MAX_HYDRATION_NOTIFICATION_SLOTS,
} from '@/features/schedule-hydration-reminders';
import { enUS } from '@/shared/i18n/locales/en-US';
import { esES } from '@/shared/i18n/locales/es-ES';
import { ptBR } from '@/shared/i18n/locales/pt-BR';
import { FakeClock } from '@/shared/lib/clock';
import { getLogicalDateKey } from '@/shared/lib/logicalDate';
import {
  formatDurationClock,
  gramsToDisplayWeight,
  mlToDisplayVolume,
  volumeToCanonicalMl,
  weightToCanonicalGrams,
} from '@/shared/lib/units';
import {
  buildSemanticTokens,
  getAccessibleOnColor,
  getContrastRatio,
  PALETTE_PRESETS,
} from '@/shared/theme/tokens';

function collectLeafKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...collectLeafKeys(v as Record<string, unknown>, path));
    } else {
      keys.push(path);
    }
  }
  return keys.sort();
}

describe('HydroTempo — Core Domain, Engines & Business Rules Suite', () => {
  describe('RN-001 & RN-002: Canonical Units & Round-Trip Fidelity (CA-037)', () => {
    it('preserves exact user values across repeated unit toggles without rounding drift', () => {
      const eightOzMl = volumeToCanonicalMl(8, 'fl_oz');
      expect(eightOzMl).toBe(237);
      // Display in L -> ml -> back to fl_oz with original metadata returns exact 8 fl oz
      expect(mlToDisplayVolume(eightOzMl, 'L', 8, 'fl_oz')).toBe(0.24);
      expect(mlToDisplayVolume(eightOzMl, 'fl_oz', 8, 'fl_oz')).toBe(8);

      const weightG = weightToCanonicalGrams(75.5, 'kg');
      expect(weightG).toBe(75_500);
      const inLb = gramsToDisplayWeight(weightG, 'lb', 75.5, 'kg');
      expect(inLb).toBeCloseTo(166.4, 1);
      expect(gramsToDisplayWeight(weightG, 'kg', 75.5, 'kg')).toBe(75.5);
    });

    it('formats countdown clocks accurately', () => {
      expect(formatDurationClock(30_000, true)).toBe('00:30');
      expect(formatDurationClock(3_661_000, false)).toBe('01:01:01');
      expect(formatDurationClock(250, true)).toBe('00:01');
      expect(formatDurationClock(0, true)).toBe('00:00');
    });
  });

  describe('RN-014 & CC-009: Logical Date & Midnight-Crossing Schedules (CA-044)', () => {
    it('assigns post-midnight water intake before bedtime to the previous logical day', () => {
      // Wake 08:00 (480), Sleep 01:30 (90)
      const tuesday0045 = new Date(2026, 10, 24, 0, 45, 0); // Nov 24 at 00:45 local
      const logical = getLogicalDateKey(tuesday0045, 480, 90, 'AUTO_SLEEP');
      expect(logical).toBe('2026-11-23');

      // Strict midnight mode assigns 00:45 to Nov 24
      const strict = getLogicalDateKey(tuesday0045, 480, 90, 'MIDNIGHT');
      expect(strict).toBe('2026-11-24');
    });
  });

  describe('RF-CFG-003: Trilingual i18n Key Parity (CA-036)', () => {
    it('maintains 100% identical translation keys across pt-BR, en-US, and es-ES', () => {
      const ptKeys = collectLeafKeys(ptBR as unknown as Record<string, unknown>);
      const enKeys = collectLeafKeys(enUS as unknown as Record<string, unknown>);
      const esKeys = collectLeafKeys(esES as unknown as Record<string, unknown>);
      expect(enKeys).toEqual(ptKeys);
      expect(esKeys).toEqual(ptKeys);
      expect(ptKeys.length).toBeGreaterThan(150);
    });
  });

  describe('RN-025: WCAG Contrast Guardian & Semantic Tokens (CA-038)', () => {
    it('selects accessible foreground colors for all palettes and extreme custom colors', () => {
      for (const preset of PALETTE_PRESETS) {
        for (const scheme of ['light', 'dark'] as const) {
          const tokens = buildSemanticTokens(scheme, { paletteId: preset.id });
          expect(getContrastRatio(tokens.bg.canvas, tokens.text.primary)).toBeGreaterThanOrEqual(
            12,
          );
          expect(
            getContrastRatio(tokens.brand.primary, tokens.brand.onPrimary),
          ).toBeGreaterThanOrEqual(4.0);
        }
      }

      // Bright yellow custom background automatically chooses dark foreground text
      const onYellow = getAccessibleOnColor('#FACC15');
      expect(onYellow).toBe('#090D16');
      expect(getContrastRatio('#FACC15', onYellow)).toBeGreaterThanOrEqual(10);

      // Deep navy custom background automatically chooses white foreground text
      const onNavy = getAccessibleOnColor('#0F172A');
      expect(onNavy).toBe('#FFFFFF');
      expect(getContrastRatio('#0F172A', onNavy)).toBeGreaterThanOrEqual(12);
    });
  });

  describe('RN-009..011: Scientific Hydration & ACSM Exercise Calculator (CA-021, CA-032)', () => {
    it('calculates fluid goal discounting ~20% solid food moisture for a 75kg 28yo male', () => {
      const res = calculateScientificHydrationGoal({
        weightGrams: 75_000,
        biologicalSex: 'MALE',
        birthYear: 1998,
        currentYear: 2026,
        activityLevel: 'LIGHT',
      });
      // Total ~2756 ml -> 80% fluids ~2205 + 200 light routine -> 2400 ml
      expect(res.usedWeightFallback).toBe(false);
      expect(res.solidFoodDeductionMl).toBeGreaterThan(500);
      expect(res.suggestedFluidGoalMl).toBe(2400);
    });

    it('clamps extreme body weights within safe [1200, 4500] ml bounds', () => {
      const high = calculateScientificHydrationGoal({
        weightGrams: 220_000,
        biologicalSex: 'MALE',
        birthYear: 1995,
        currentYear: 2026,
        activityLevel: 'VERY_ACTIVE',
      });
      expect(high.suggestedFluidGoalMl).toBe(4500);
    });

    it('computes ACSM post-workout hydration bonus accurately', () => {
      expect(calculateWorkoutHydrationBonusMl(5 * 60_000, 600)).toBe(0); // < 10m ignored
      expect(calculateWorkoutHydrationBonusMl(45 * 60_000, 600)).toBe(450); // 45m @ 600ml/h = 450ml
      expect(calculateWorkoutHydrationBonusMl(60 * 60_000, 600)).toBe(600);
    });
  });

  describe('RN-005..008: Compound TimelineCompiler & Deterministic WorkoutTimerEngine (CA-005..010, CA-041, CA-043)', () => {
    it('compiles compound multi-block workouts and honors cascade overrides (Block ?? Workout ?? Global)', () => {
      const eff = resolveEffectiveStepConfig(
        DEFAULT_APP_SETTINGS,
        { workColorHex: '#FF0000', soundPackId: 'bell' },
        { workColorHex: '#00FF00' },
      );
      expect(eff.workColorHex).toBe('#00FF00'); // Block wins
      expect(eff.soundPackId).toBe('bell'); // Workout wins over global
      expect(eff.restColorHex).toBe('#0284C7'); // Global default

      const plan = compileWorkoutTimeline(
        {
          id: 'w1',
          name: '60m Compound',
          category: 'FUNCTIONAL',
          overrides: null,
          blocks: [
            {
              id: 'b1',
              sortOrder: 0,
              name: 'Jump Rope',
              blockMode: 'CONTINUOUS',
              prepDurationMs: 10_000,
              workDurationMs: 30 * 60_000,
              restDurationMs: 0,
              setsCount: 1,
              cyclesCount: 1,
              cycleRestDurationMs: 0,
              blockRestDurationMs: 60_000,
              exercises: [],
            },
            {
              id: 'b2',
              sortOrder: 1,
              name: 'Calisthenics',
              blockMode: 'INTERVAL',
              prepDurationMs: 0,
              workDurationMs: 40_000,
              restDurationMs: 20_000,
              setsCount: 3,
              cyclesCount: 1,
              cycleRestDurationMs: 0,
              blockRestDurationMs: 0,
              exercises: [],
            },
          ],
        },
        DEFAULT_APP_SETTINGS,
      );

      // Block 1: PREP (10s) + WORK (1800s) + TRANSITION (60s)
      // Block 2: WORK (40s) + REST (20s) + WORK (40s) + REST (20s) + WORK (40s) [trailing rest omitted!]
      expect(plan.steps.map((s) => s.phase)).toEqual([
        'PREP',
        'WORK',
        'TRANSITION',
        'WORK',
        'REST',
        'WORK',
        'REST',
        'WORK',
      ]);
      expect(plan.totalWorkSets).toBe(4);
      expect(plan.totalPlannedDurationMs).toBe(
        (10 + 1800 + 60 + 40 + 20 + 40 + 20 + 40) * 1000,
      );
    });

    it('runs deterministically with zero drift, ignores manual wall-clock jumps, handles +30s/-10s, and restores checkpoints', () => {
      const clock = new FakeClock('2026-11-25T15:00:00.000Z');
      const engine = new WorkoutTimerEngine(clock);

      const tabataPlan = compileWorkoutTimeline(
        {
          id: 'tab1',
          name: 'Mini Tabata',
          category: 'TABATA',
          overrides: null,
          blocks: [
            {
              id: 'b1',
              sortOrder: 0,
              name: 'Sprint',
              blockMode: 'INTERVAL',
              prepDurationMs: 10_000,
              workDurationMs: 20_000,
              restDurationMs: 10_000,
              setsCount: 2,
              cyclesCount: 1,
              cycleRestDurationMs: 0,
              blockRestDurationMs: 0,
              exercises: [],
            },
          ],
        },
        DEFAULT_APP_SETTINGS,
      );

      engine.start(tabataPlan, '2026-11-25');
      expect(engine.getSnapshot()?.currentStep.phase).toBe('PREP');

      // Jump wall clock +2 hours manually (`CC-007`): monotonic countdown must NOT jump!
      clock.jumpWallClockMs(2 * 3_600_000);
      engine.tick();
      expect(engine.getSnapshot()?.stepRemainingMs).toBe(10_000);

      // Advance 6s -> 4s left in PREP -> subtract -10s (`CA-010`) -> immediately enters WORK!
      clock.advanceMs(6_000);
      engine.tick();
      expect(engine.getSnapshot()?.stepRemainingMs).toBe(4_000);

      const adjustEvents = engine.adjustCurrentStepDuration(-10_000);
      expect(adjustEvents[0]?.type).toBe('STEP_ENTERED');
      expect(engine.getSnapshot()?.currentStep.phase).toBe('WORK');
      expect(engine.getSnapshot()?.stepRemainingMs).toBe(20_000);

      // Add +30s to current WORK step (`CA-010`) -> becomes 50s remaining!
      engine.adjustCurrentStepDuration(30_000);
      expect(engine.getSnapshot()?.stepRemainingMs).toBe(50_000);

      // Pause for 15s (`CA-009`): paused time must NOT count toward effectiveActiveMs
      engine.pause();
      clock.advanceMs(15_000);
      engine.resume();
      expect(engine.getSnapshot()?.totalPausedMs).toBe(15_000);
      expect(engine.getSnapshot()?.effectiveActiveMs).toBe(6_000);

      // Serialize checkpoint, simulate background 25s passage, restore into fresh engine (`CA-041`)
      const checkpoint = engine.serializeCheckpoint()!;
      expect(checkpoint).not.toBeNull();

      clock.advanceMs(25_000);
      const recoveredEngine = new WorkoutTimerEngine(clock);
      recoveredEngine.restoreFromCheckpoint(checkpoint, true);
      expect(recoveredEngine.getSnapshot()?.stepRemainingMs).toBe(25_000);
      expect(recoveredEngine.getSnapshot()?.effectiveActiveMs).toBe(31_000);
    });
  });

  describe('RN-015..018: Notification Slot Budget & Goal Met Cancellation (CA-028, CA-029, CA-049)', () => {
    it('never exceeds 48 hydration slots and cancels remaining today reminders when 100% goal is met', () => {
      const morning = new Date(2026, 10, 25, 9, 0, 0);

      const slotsWhenPending = computeHydrationReminderTimestamps({
        now: morning,
        profile: { wakeTimeMin: 420, sleepTimeMin: 1380, dayRolloverMode: 'AUTO_SLEEP' },
        settings: {
          remindersEnabled: true,
          remindersPausedUntil: null,
          reminderStrategy: 'FIXED_INTERVAL',
          reminderIntervalMin: 60,
          reminderCustomTimes: [],
          reminderActiveDaysMask: 127,
          quietHours: [{ startHm: '12:00', endHm: '13:00' }],
          stopWhenGoalMet: true,
        },
        todayRemainingMl: 1400,
        todayGoalMet: false,
        defaultCupMl: 250,
      });

      expect(slotsWhenPending.length).toBe(MAX_HYDRATION_NOTIFICATION_SLOTS);
      // Quiet hour 12:00-13:00 must never appear
      expect(slotsWhenPending.some((d) => d.getHours() === 12)).toBe(false);
      // Today (Nov 25) has reminders when goal not met
      expect(slotsWhenPending.some((d) => d.getDate() === 25)).toBe(true);

      const slotsWhenMet = computeHydrationReminderTimestamps({
        now: morning,
        profile: { wakeTimeMin: 420, sleepTimeMin: 1380, dayRolloverMode: 'AUTO_SLEEP' },
        settings: {
          remindersEnabled: true,
          remindersPausedUntil: null,
          reminderStrategy: 'FIXED_INTERVAL',
          reminderIntervalMin: 60,
          reminderCustomTimes: [],
          reminderActiveDaysMask: 127,
          quietHours: [],
          stopWhenGoalMet: true,
        },
        todayRemainingMl: 0,
        todayGoalMet: true,
        defaultCupMl: 250,
      });

      // Zero slots on Nov 25, resumes cleanly on Nov 26 morning!
      expect(slotsWhenMet.some((d) => d.getDate() === 25)).toBe(false);
      expect(slotsWhenMet[0]?.getDate()).toBe(26);
      expect(slotsWhenMet.length).toBeLessThanOrEqual(MAX_HYDRATION_NOTIFICATION_SLOTS);
    });
  });

  describe('RN-023 & RN-027: Goal Criteria & Backup Validation Security (CA-051)', () => {
    it('evaluates workout goal completion criteria accurately', () => {
      expect(
        doesSessionCountForGoal(
          { status: 'PARTIAL', effectiveActiveMs: 42 * 60_000, plannedDurationMs: 50 * 60_000 },
          'PCT_80',
        ),
      ).toBe(true);
      expect(
        doesSessionCountForGoal(
          { status: 'PARTIAL', effectiveActiveMs: 42 * 60_000, plannedDurationMs: 50 * 60_000 },
          'STRICT_100',
        ),
      ).toBe(false);
    });

    it('rejects corrupted, wrong-header, or future-version backup JSON before touching SQLite', async () => {
      const badJson = await validateAndRestoreBackupJson('{corrupted');
      expect(badJson).toEqual({ ok: false, reason: 'INVALID_JSON' });

      const wrongHeader = await validateAndRestoreBackupJson(
        JSON.stringify({ magic: 'OTHER_APP', formatVersion: 1 }),
      );
      expect(wrongHeader).toEqual({ ok: false, reason: 'UNRECOGNIZED_HEADER' });

      const futureVer = await validateAndRestoreBackupJson(
        JSON.stringify({ magic: 'HYDROTEMPO_BACKUP', formatVersion: 99 }),
      );
      expect(futureVer).toEqual({ ok: false, reason: 'UNSUPPORTED_FUTURE_VERSION' });
    });
  });
});
