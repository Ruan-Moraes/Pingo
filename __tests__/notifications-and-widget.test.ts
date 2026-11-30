import { DEFAULT_APP_SETTINGS } from '@/entities/app-settings';
import { compileWorkoutTimeline } from '@/entities/workout';
import {
  buildHydroWidgetProps,
  buildHydroWidgetTimeline,
  nextRolloverDate,
  type HydroWidgetLabels,
  type HydroWidgetState,
} from '@/features/home-screen-widget';
import { WorkoutTimerEngine } from '@/features/run-workout-session/timerEngine';
import {
  buildHydrationNotificationData,
  hydrationReminderBody,
} from '@/features/schedule-hydration-reminders';
import { buildWorkoutStatusContent } from '@/features/workout-live-status';
import { i18n } from '@/shared/i18n';
import { FakeClock } from '@/shared/lib/clock';
import {
  claimNotificationResponse,
  foregroundPresentationFor,
  notificationResponseKey,
  setWorkoutForeground,
} from '@/shared/notifications';

beforeAll(async () => {
  await i18n.changeLanguage('pt-BR');
});

function startedEngine() {
  const clock = new FakeClock('2026-11-25T15:00:00.000Z');
  const engine = new WorkoutTimerEngine(clock);
  const plan = compileWorkoutTimeline(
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
  engine.start(plan, '2026-11-25');
  return { clock, engine };
}

describe('Workout live status content (RF-TRN-017)', () => {
  it('shows the phase, the set and what comes next while running', () => {
    const { clock, engine } = startedEngine();
    clock.advanceMs(10_000); // PREP -> WORK set 1
    engine.tick();
    const snap = engine.getSnapshot()!;
    const now = 1_000_000;
    const c = buildWorkoutStatusContent(snap, { now, locale: 'pt-BR' });

    expect(c.phase).toBe('WORK');
    expect(c.title).toBe('TRABALHO · Série 1/3');
    expect(c.nextLabel).toBe('DESCANSO · 00:10');
    expect(c.body).toContain('A seguir: DESCANSO · 00:10');
    expect(c.body).toContain('termina às');
    expect(c.stepEndsAtMs).toBe(now + snap.stepRemainingMs);
    expect(c.stepStartedAtMs).toBe(now - snap.stepElapsedMs);
    expect(c.paused).toBe(false);
    expect(c.colorHex).toBe(snap.currentStep.effectiveConfig.workColorHex);
  });

  it('freezes the countdown while paused', () => {
    const { clock, engine } = startedEngine();
    clock.advanceMs(4_000);
    engine.tick();
    engine.pause();
    const c = buildWorkoutStatusContent(engine.getSnapshot()!, { now: 0 });

    expect(c.paused).toBe(true);
    expect(c.stepEndsAtMs).toBeNull();
    expect(c.stepStartedAtMs).toBeNull();
    expect(c.body).toBe('Pausado · 00:06 restantes na etapa');
  });
});

describe('Notification response de-duplication (RF-HID-011)', () => {
  it('counts the same tap once, whichever path delivers it', () => {
    const response = {
      actionIdentifier: 'DRINK_CUP_1',
      notification: { date: 1764000000000, request: { identifier: 'hid_slot_3' } },
    };
    const key = notificationResponseKey(response);
    expect(claimNotificationResponse(key)).toBe(true);
    expect(claimNotificationResponse(key)).toBe(false);
    expect(
      claimNotificationResponse(notificationResponseKey({ ...response, actionIdentifier: 'DRINK_CUP_2' })),
    ).toBe(true);
  });
});

describe('Foreground presentation', () => {
  afterEach(() => setWorkoutForeground(null));

  it('keeps water banners out of a work set but not out of rest', () => {
    setWorkoutForeground('WORK', true);
    expect(foregroundPresentationFor('hid_slot_0').banner).toBe(false);
    setWorkoutForeground('REST', true);
    expect(foregroundPresentationFor('hid_slot_0').banner).toBe(true);
    setWorkoutForeground('WORK', false);
    expect(foregroundPresentationFor('hid_slot_0').banner).toBe(true);
  });

  it('never pops the sticky workout row over the app', () => {
    expect(foregroundPresentationFor('trn_ongoing')).toEqual({ banner: false, list: true, sound: false });
    expect(foregroundPresentationFor('trn_completion').banner).toBe(true);
  });
});

describe('Hydration reminder payload', () => {
  it('carries the notification cups (at most three) so snoozed reminders keep working buttons', () => {
    const cups = [
      { id: 'c1', capacityMl: 300, name: 'Copo' },
      { id: 'c2', capacityMl: 750, name: 'Squeeze' },
      { id: 'c3', capacityMl: 500, name: 'Garrafa' },
      { id: 'c4', capacityMl: 200, name: 'Xícara' },
    ];
    expect(buildHydrationNotificationData(cups)).toEqual({
      kind: 'hydration_reminder',
      cups: [
        { id: 'c1', ml: 300, name: 'Copo' },
        { id: 'c2', ml: 750, name: 'Squeeze' },
        { id: 'c3', ml: 500, name: 'Garrafa' },
      ],
    });
    expect(buildHydrationNotificationData([])).toEqual({ kind: 'hydration_reminder', cups: [] });
  });

  it('rotates the body text but keeps a custom message as is', () => {
    const bodies = [0, 1, 2, 3].map((i) => hydrationReminderBody(i, '1,2 L'));
    expect(new Set(bodies.slice(0, 3)).size).toBe(3);
    expect(bodies[3]).toBe(bodies[0]);
    expect(bodies.every((b) => b.includes('1,2 L'))).toBe(true);
    expect(hydrationReminderBody(2, '1,2 L', '  Bebe água!  ')).toBe('Bebe água!');
  });
});

describe('Home-screen widget', () => {
  const labels: HydroWidgetLabels = {
    title: 'Água hoje',
    nextReminder: (time) => `Próximo ${time}`,
    goalMet: 'Meta batida',
    paused: 'Pausados',
    off: 'Desligados',
    noMoreToday: 'Sem mais hoje',
    streak: (d) => (d > 0 ? `🔥 ${d}` : ''),
    remaining: (v) => `Faltam ${v}`,
    ofGoal: (g) => `de ${g}`,
    pausedShort: 'Pausados',
    offShort: 'Desligados',
    noMoreTodayShort: 'Fim por hoje',
    streakShort: (d) => (d > 0 ? `🔥 ${d} dias` : ''),
  };
  const base: HydroWidgetState = {
    consumedMl: 1250,
    goalMl: 2000,
    baseGoalMl: 1800,
    streakDays: 4,
    remindersEnabled: true,
    remindersPaused: false,
    volumeUnit: 'ml',
    locale: 'pt-BR',
    waterLightHex: '#0E7C9A',
    waterDarkHex: '#2CC6E8',
  };
  const at = (h: number, m = 0) => new Date(2026, 10, 26, h, m, 0, 0);

  it('builds pre-formatted props', () => {
    const p = buildHydroWidgetProps(base, at(14, 30), labels);
    expect(p.progress).toBeCloseTo(0.625);
    expect(p.percentLabel).toBe('63%');
    // Liters from 1 000 ml, like the rest of the app.
    expect(p.amountLabel).toMatch(/^1,2\d* L \/ 2 L$/);
    expect(p.nextLabel).toContain('Próximo');
    expect(p.streakLabel).toBe('🔥 4');
  });

  it('builds the fields of the 1×1 and 2×2 Android widgets', () => {
    const p = buildHydroWidgetProps(base, at(14, 30), labels);
    expect(p.consumedLabel).toMatch(/^1,2\d* L$/);
    expect(p.goalLabel).toBe('de 2 L');
    expect(p.remainingLabel).toBe('Faltam 750 ml');
    expect(p.reminderLine).toBe('🔔 14:30');
    expect(p.streakShortLabel).toBe('🔥 4 dias');

    const met = buildHydroWidgetProps({ ...base, consumedMl: 2100 }, at(15), labels);
    expect(met.remainingLabel).toBe('Meta batida');
    expect(met.reminderLine).toBe('');
    expect(buildHydroWidgetProps({ ...base, remindersPaused: true }, at(15), labels).reminderLine).toBe('🔕 Pausados');
    expect(buildHydroWidgetProps({ ...base, remindersEnabled: false }, at(15), labels).reminderLine).toBe('🔕 Desligados');
    expect(buildHydroWidgetProps(base, null, labels).reminderLine).toBe('🔕 Fim por hoje');
    expect(buildHydroWidgetProps({ ...base, streakDays: 0 }, at(15), labels).streakShortLabel).toBe('');
  });

  it('prefers goal reached, then off, then paused over the next time', () => {
    expect(buildHydroWidgetProps({ ...base, consumedMl: 2100 }, at(15), labels).nextLabel).toBe('Meta batida');
    expect(buildHydroWidgetProps({ ...base, consumedMl: 2100 }, at(15), labels).progress).toBe(1);
    expect(buildHydroWidgetProps({ ...base, remindersEnabled: false }, at(15), labels).nextLabel).toBe('Desligados');
    expect(buildHydroWidgetProps({ ...base, remindersPaused: true }, at(15), labels).nextLabel).toBe('Pausados');
    expect(buildHydroWidgetProps(base, null, labels).nextLabel).toBe('Sem mais hoje');
  });

  it('plans an iOS timeline that advances reminders and resets at the day rollover', () => {
    const now = at(13);
    const reminders = [at(14), at(16), at(18)];
    const rollover = at(23, 59);
    const entries = buildHydroWidgetTimeline(base, reminders, rollover, labels, now);

    expect(entries.map((e) => e.date.getTime())).toEqual([now, ...reminders, rollover].map((d) => d.getTime()));
    expect(entries[0]!.props.nextLabel).toContain('Próximo');
    // At 18:00 there is no later reminder before the rollover.
    expect(entries[3]!.props.nextLabel).toBe('Sem mais hoje');
    // After the rollover the day's water starts again at zero, on the base goal.
    expect(entries[4]!.props.progress).toBe(0);
    expect(entries[4]!.props.percentLabel).toBe('0%');
  });

  it('finds the next rollover strictly after now', () => {
    expect(nextRolloverDate(150, at(1, 0)).getTime()).toBe(at(2, 30).getTime());
    const nextDay = nextRolloverDate(150, at(14, 0));
    expect(nextDay.getDate()).toBe(27);
    expect(nextDay.getHours()).toBe(2);
    expect(nextRolloverDate(0, at(0, 0)).getDate()).toBe(27);
  });
});
