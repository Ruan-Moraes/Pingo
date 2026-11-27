/** True while water reminders are paused (e.g. "Pausar hoje" until tomorrow's wake-up). */
export function isRemindersPaused(pausedUntil: string | null | undefined): boolean {
  return !!pausedUntil && new Date(pausedUntil).getTime() > Date.now();
}

/** Current minute of the day rounded to `step` minutes. */
export function nowMinuteRounded(step = 15): number {
  const d = new Date();
  return Math.round((d.getHours() * 60 + d.getMinutes()) / step) * step;
}
