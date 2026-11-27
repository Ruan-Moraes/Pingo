/**
 * PERF-003: reminders are reconciled by diff (only what changed is cancelled/mockScheduled), with ids taken
 * from the reminder's date so they survive earlier reminders passing.
 */
const mockScheduled = new Map<string, { identifier: string; content: unknown; trigger: unknown }>();
const mockCalls = { schedule: 0, cancel: 0 };

jest.mock('expo-notifications', () => ({
  SchedulableTriggerInputTypes: { DATE: 'date' },
  getAllScheduledNotificationsAsync: jest.fn(async () => [...mockScheduled.values()]),
  cancelScheduledNotificationAsync: jest.fn(async (id: string) => {
    mockCalls.cancel += 1;
    mockScheduled.delete(id);
  }),
  scheduleNotificationAsync: jest.fn(async (req: { identifier: string; content: unknown; trigger: unknown }) => {
    mockCalls.schedule += 1;
    mockScheduled.set(req.identifier, req);
    return req.identifier;
  }),
}));

import {
  applyHydrationPlan,
  hydrationReminderId,
  ordinalWithinDay,
  type PlannedHydrationReminder,
} from '@/features/schedule-hydration-reminders';
import { kvStore } from '@/shared/lib/kvStore';

function plan(dates: Date[], body = 'Beba 250 ml'): PlannedHydrationReminder[] {
  return dates.map((date) => ({
    identifier: hydrationReminderId(date),
    date,
    content: { title: 'Hora da água', body },
  }));
}

const d = (h: number, m = 0, day = 28) => new Date(2026, 10, day, h, m, 0, 0);

beforeEach(() => {
  mockScheduled.clear();
  mockCalls.schedule = 0;
  mockCalls.cancel = 0;
  kvStore.clearAll();
});

describe('Hydration reminder ids and body rotation', () => {
  it('derives a stable id from the local date and minute', () => {
    expect(hydrationReminderId(d(9, 5))).toBe('hid_202611280905');
    expect(hydrationReminderId(d(21, 30, 29))).toBe('hid_202611292130');
  });

  it('numbers reminders within their own day, so consecutive ones differ and future days are stable', () => {
    expect(ordinalWithinDay([d(9), d(11), d(13), d(9, 0, 29), d(11, 0, 29)])).toEqual([0, 1, 2, 0, 1]);
  });
});

describe('applyHydrationPlan (PERF-003)', () => {
  it('schedules everything the first time', async () => {
    const res = await applyHydrationPlan(plan([d(9), d(11), d(13)]));
    expect(res).toEqual({ cancelled: 0, scheduled: 3 });
    expect([...mockScheduled.keys()].sort()).toEqual(['hid_202611280900', 'hid_202611281100', 'hid_202611281300']);
  });

  it('does nothing when the plan did not change (a foreground with no new data)', async () => {
    await applyHydrationPlan(plan([d(9), d(11), d(13)]));
    mockCalls.schedule = 0;
    mockCalls.cancel = 0;
    const res = await applyHydrationPlan(plan([d(9), d(11), d(13)]));
    expect(res).toEqual({ cancelled: 0, scheduled: 0 });
    expect(mockCalls).toEqual({ schedule: 0, cancel: 0 });
  });

  it('only adds and removes the changed reminders when one passes and a new one enters', async () => {
    await applyHydrationPlan(plan([d(9), d(11), d(13)]));
    mockScheduled.delete('hid_202611280900'); // delivered by the OS
    const res = await applyHydrationPlan(plan([d(11), d(13), d(15)]));
    expect(res).toEqual({ cancelled: 0, scheduled: 1 });
    expect([...mockScheduled.keys()].sort()).toEqual(['hid_202611281100', 'hid_202611281300', 'hid_202611281500']);
  });

  it('reschedules every reminder whose content changed (water logged → new remaining amount)', async () => {
    await applyHydrationPlan(plan([d(9), d(11)], 'Beba 500 ml'));
    const res = await applyHydrationPlan(plan([d(9), d(11)], 'Beba 250 ml'));
    expect(res).toEqual({ cancelled: 2, scheduled: 2 });
    expect((mockScheduled.get('hid_202611280900')!.content as { body: string }).body).toBe('Beba 250 ml');
  });

  it('cancels every other hid_* (old slot ids, a pending snooze) but never workout trn_* ones', async () => {
    mockScheduled.set('hid_slot_0', { identifier: 'hid_slot_0', content: {}, trigger: {} });
    mockScheduled.set('hid_snooze', { identifier: 'hid_snooze', content: {}, trigger: {} });
    mockScheduled.set('trn_done', { identifier: 'trn_done', content: {}, trigger: {} });
    await applyHydrationPlan(plan([d(9)]));
    expect([...mockScheduled.keys()].sort()).toEqual(['hid_202611280900', 'trn_done']);
  });

  it('reschedules a reminder the OS lost even if the saved signature matches', async () => {
    await applyHydrationPlan(plan([d(9), d(11)]));
    mockScheduled.delete('hid_202611281100');
    const res = await applyHydrationPlan(plan([d(9), d(11)]));
    expect(res).toEqual({ cancelled: 0, scheduled: 1 });
  });

  it('cancels everything when reminders are turned off (empty plan)', async () => {
    await applyHydrationPlan(plan([d(9), d(11)]));
    const res = await applyHydrationPlan([]);
    expect(res).toEqual({ cancelled: 2, scheduled: 0 });
    expect(mockScheduled.size).toBe(0);
  });
});
