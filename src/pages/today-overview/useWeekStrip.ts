import { useMemo } from 'react';
import { useHydroTempoStore } from '@/app/store/useHydroTempoStore';
import { getMonthCalendarSummaries, type CalendarDaySummary } from '@/entities/goal';
import { addDaysToDateKey, fromCalendarDateKey } from '@/shared/lib/logicalDate';
import { formatDate } from '@/shared/lib/dateFormat';
import { readAt } from '@/shared/lib/readAt';

export type WeekDayState = 'done' | 'partial' | 'rest' | 'today' | 'none' | 'future';
export interface WeekDay {
  dateKey: string;
  /** One-letter weekday label ("S", "T"…) in the current locale. */
  letter: string;
  state: WeekDayState;
  isToday: boolean;
}

/** Current week (respecting first day of week) with each day's workout state. */
export function useWeekStrip(): WeekDay[] {
  const today = useHydroTempoStore((s) => s.todayLogicalDate);
  const firstDay = useHydroTempoStore((s) => s.settings.firstDayOfWeek);
  const locale = useHydroTempoStore((s) => s.effectiveLocale);
  const restMask = useHydroTempoStore((s) => s.workoutGoalProgress.goal.restDaysMask);
  const revision = useHydroTempoStore((s) => s.dataRevision);

  return useMemo(() => {
    return readAt(revision, () => {
      const t = fromCalendarDateKey(today);
      const offset = (t.getDay() - firstDay + 7) % 7;
      const start = addDaysToDateKey(today, -offset);
      const keys = Array.from({ length: 7 }, (_, i) => addDaysToDateKey(start, i));
      const months = new Map<string, Map<string, CalendarDaySummary>>();
      const summary = (key: string) => {
        const d = fromCalendarDateKey(key);
        const mk = `${d.getFullYear()}-${d.getMonth()}`;
        if (!months.has(mk)) {
          try {
            months.set(mk, getMonthCalendarSummaries(d.getFullYear(), d.getMonth()));
          } catch {
            months.set(mk, new Map());
          }
        }
        return months.get(mk)!.get(key);
      };
      return keys.map((key) => {
        const d = fromCalendarDateKey(key);
        const s = summary(key);
        const isToday = key === today;
        const restByMask = (restMask & (1 << d.getDay())) !== 0;
        let state: WeekDayState = 'none';
        if (s?.workoutDayStatus === 'MET') state = 'done';
        else if (s?.workoutDayStatus === 'PARTIAL') state = 'partial';
        else if (s?.workoutDayStatus === 'REST_DAY' || s?.isManualRestDay || restByMask) state = 'rest';
        else if (isToday) state = 'today';
        else if (key > today) state = 'future';
        const letter = formatDate(d, locale, { weekday: 'narrow' }).toUpperCase();
        return { dateKey: key, letter, state, isToday };
      });
    });
  }, [today, firstDay, locale, restMask, revision]);
}
