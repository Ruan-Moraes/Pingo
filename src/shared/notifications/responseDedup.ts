import { kvStore } from '@/shared/lib/kvStore';

const KV_KEY = 'hydrotempo.handled_notification_responses.v1';
const MAX_REMEMBERED = 20;

/**
 * One tap can reach the app up to three ways: the live listener, the Android background task, and
 * `getLastNotificationResponseAsync()` on the next cold start. The key makes sure it counts once.
 */
export function notificationResponseKey(response: {
  actionIdentifier: string;
  notification: { date: number; request: { identifier: string } };
}): string {
  return `${response.notification.request.identifier}|${response.actionIdentifier}|${response.notification.date}`;
}

/** Returns `true` the first time a key is seen and remembers it; `false` for repeats. */
export function claimNotificationResponse(key: string): boolean {
  const seen = kvStore.getJson<string[]>(KV_KEY) ?? [];
  if (seen.includes(key)) return false;
  kvStore.setJson(KV_KEY, [key, ...seen].slice(0, MAX_REMEMBERED));
  return true;
}
