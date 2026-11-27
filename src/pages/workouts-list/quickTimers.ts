import type { QuickTimerMode, QuickTimerParams } from '@/entities/workout';

export interface QuickConfig {
  mode: QuickTimerMode;
  prep: number;
  work: number;
  rest: number;
  sets: number;
}

/** Default quick timers (seconds), same as the prototype `QUICK`. */
export const QUICK_DEFAULTS: QuickConfig[] = [
  { mode: 'INTERVAL', prep: 10, work: 30, rest: 15, sets: 6 },
  { mode: 'TABATA', prep: 10, work: 20, rest: 10, sets: 8 },
  { mode: 'EMOM', prep: 10, work: 60, rest: 0, sets: 12 },
  { mode: 'AMRAP', prep: 10, work: 600, rest: 0, sets: 1 },
  { mode: 'STOPWATCH', prep: 5, work: 0, rest: 0, sets: 1 },
];

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const fs = (v: number) => (v < 60 ? `${v}s` : mmss(v));

/** Compact config label: "6× 30s/15s", "12× 1:00", "10:00", or the free label for the stopwatch. */
export function quickLabel(q: QuickConfig, freeLabel: string): string {
  if (q.mode === 'STOPWATCH') return freeLabel;
  if (q.mode === 'AMRAP') return mmss(q.work);
  return q.rest ? `${q.sets}× ${fs(q.work)}/${fs(q.rest)}` : `${q.sets}× ${fs(q.work)}`;
}

export function quickTotal(q: QuickConfig): number | null {
  if (q.mode === 'STOPWATCH') return null;
  return q.prep + q.sets * q.work + Math.max(0, q.sets - 1) * q.rest;
}

export function toParams(q: QuickConfig, title: string, blockTitle?: string): QuickTimerParams {
  return { mode: q.mode, title, blockTitle, prepSeconds: q.prep, workSeconds: q.work, restSeconds: q.rest, setsCount: q.sets };
}

export function fromParams(p: QuickTimerParams): QuickConfig {
  return { mode: p.mode, prep: p.prepSeconds, work: p.workSeconds, rest: p.restSeconds, sets: p.setsCount };
}

export { mmss as quickMmss };
