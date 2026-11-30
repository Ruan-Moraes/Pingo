import {
  computeBedtimeNoticeTimestamps,
  computeHydrationReminderTimestamps,
  isWaterDiscouragedAt,
  type ReminderPlannerInput,
} from '@/features/schedule-hydration-reminders';
import { getDrinkingWindowEndMinute, isInBedtimeCutoff } from '@/shared/lib/logicalDate';

const minuteOf = (d: Date) => d.getHours() * 60 + d.getMinutes();

function input(overrides: Partial<ReminderPlannerInput['settings']> = {}, now = new Date(2026, 10, 25, 9, 0, 0)): ReminderPlannerInput {
  return {
    now,
    // Wake 07:00, sleep 23:00
    profile: { wakeTimeMin: 420, sleepTimeMin: 1380, dayRolloverMode: 'AUTO_SLEEP' },
    settings: {
      remindersEnabled: true,
      remindersPausedUntil: null,
      reminderStrategy: 'FIXED_INTERVAL',
      reminderIntervalMin: 30,
      reminderCustomTimes: [],
      reminderActiveDaysMask: 127,
      quietHours: [],
      stopWhenGoalMet: true,
      bedtimeCutoffMin: 120,
      ...overrides,
    },
    todayRemainingMl: 1500,
    todayGoalMet: false,
    defaultCupMl: 250,
  };
}

describe('bedtime cutoff', () => {
  it('computes the end of the drinking window, keeping at least 4 h awake', () => {
    expect(getDrinkingWindowEndMinute(420, 1380, 120)).toBe(1260); // 21:00
    expect(getDrinkingWindowEndMinute(480, 90, 180)).toBe(1350); // sleep 01:30 → 22:30
    // 5 h awake: a 3 h cutoff is shortened to 1 h
    expect(getDrinkingWindowEndMinute(600, 900, 180)).toBe(840);
    expect(getDrinkingWindowEndMinute(420, 1380, 0)).toBe(1380);
  });

  it('marks the cutoff → wake-up span as discouraged', () => {
    expect(isInBedtimeCutoff(1259, 420, 1380, 120)).toBe(false);
    expect(isInBedtimeCutoff(1260, 420, 1380, 120)).toBe(true);
    expect(isInBedtimeCutoff(60, 420, 1380, 120)).toBe(true);
    expect(isInBedtimeCutoff(420, 420, 1380, 120)).toBe(false);
    expect(isInBedtimeCutoff(1300, 420, 1380, 0)).toBe(false);
  });

  it('never schedules a reminder after the cutoff (interval strategy)', () => {
    const slots = computeHydrationReminderTimestamps(input());
    expect(slots.length).toBeGreaterThan(0);
    // Last reminder ≥ 20 min before 21:00.
    expect(slots.every((d) => minuteOf(d) <= 1240 && minuteOf(d) >= 420)).toBe(true);
  });

  it('keeps the old 30-min-before-sleep end when the cutoff is off', () => {
    const slots = computeHydrationReminderTimestamps(input({ bedtimeCutoffMin: 0 }));
    expect(slots.some((d) => minuteOf(d) > 1260)).toBe(true);
  });

  it('drops custom times that fall after the cutoff', () => {
    const slots = computeHydrationReminderTimestamps(
      input({ reminderStrategy: 'CUSTOM_TIMES', reminderCustomTimes: ['10:00', '20:30', '21:30', '22:30'] }),
    );
    const minutes = new Set(slots.map(minuteOf));
    expect(minutes.has(600)).toBe(true);
    expect(minutes.has(1230)).toBe(true);
    expect(minutes.has(1290)).toBe(false);
    expect(minutes.has(1350)).toBe(false);
  });

  it('spreads adaptive reminders over the shorter window', () => {
    const now = new Date(2026, 10, 25, 18, 0, 0);
    const slots = computeHydrationReminderTimestamps({ ...input({ reminderStrategy: 'ADAPTIVE' }, now), todayRemainingMl: 1000 });
    const today = slots.filter((d) => d.getDate() === 25);
    expect(today.length).toBeGreaterThan(0);
    expect(today.every((d) => minuteOf(d) < 1260)).toBe(true);
  });

  it('plans the "stop drinking" notice at the cutoff for the next days', () => {
    const notices = computeBedtimeNoticeTimestamps(input());
    expect(notices).toHaveLength(2);
    expect(notices.map((d) => [d.getDate(), minuteOf(d)])).toEqual([
      [25, 1260],
      [26, 1260],
    ]);
  });

  it('skips the notice when the cutoff is off, reminders are off, or today is done', () => {
    expect(computeBedtimeNoticeTimestamps(input({ bedtimeCutoffMin: 0 }))).toHaveLength(0);
    expect(computeBedtimeNoticeTimestamps(input({ remindersEnabled: false }))).toHaveLength(0);
    const met = computeBedtimeNoticeTimestamps({ ...input(), todayGoalMet: true });
    expect(met.map((d) => d.getDate())).toEqual([26, 27]);
    // Already past today's cutoff → starts tomorrow
    const late = computeBedtimeNoticeTimestamps(input({}, new Date(2026, 10, 25, 21, 30, 0)));
    expect(late[0]?.getDate()).toBe(26);
  });

  it('isWaterDiscouragedAt follows the profile and setting', () => {
    const profile = { wakeTimeMin: 420, sleepTimeMin: 1380 };
    expect(isWaterDiscouragedAt(new Date(2026, 10, 25, 21, 15), profile, { bedtimeCutoffMin: 120 })).toBe(true);
    expect(isWaterDiscouragedAt(new Date(2026, 10, 25, 20, 15), profile, { bedtimeCutoffMin: 120 })).toBe(false);
    expect(isWaterDiscouragedAt(new Date(2026, 10, 25, 21, 15), profile, { bedtimeCutoffMin: 0 })).toBe(false);
  });
});
