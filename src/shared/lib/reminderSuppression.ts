/**
 * Holds water reminders back while something else needs the user's attention (a focus session). Every
 * reminder reconcile reads it, so a refresh on foreground does not bring reminders back mid-session.
 */
let focusSuppressUntilMs: number | null = null;

export function setFocusReminderSuppression(untilMs: number | null): void {
  focusSuppressUntilMs = untilMs;
}

/** The later of `requested` and the focus suppression still in force, if any. */
export function effectiveSuppressUntil(requested: number | null | undefined, now = Date.now()): number | null {
  const focus = focusSuppressUntilMs !== null && focusSuppressUntilMs > now ? focusSuppressUntilMs : null;
  if (requested == null) return focus;
  if (focus == null) return requested;
  return Math.max(requested, focus);
}
