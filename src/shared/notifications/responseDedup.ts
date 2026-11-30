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

/** Forgets a key claimed for a tap that then failed, so pressing the same button again is not ignored. */
export function releaseNotificationResponse(key: string): void {
  const seen = kvStore.getJson<string[]>(KV_KEY) ?? [];
  if (seen.includes(key)) kvStore.setJson(KV_KEY, seen.filter((k) => k !== key));
}

/**
 * The `data` of a notification as the app scheduled it. The listener gets it parsed, but the Android
 * background task receives the raw native payload, where it is a JSON string in `dataString`; reading
 * only `data` there made every button fall back to default volumes.
 */
export function notificationContentData(content: { data?: unknown; dataString?: unknown }): Record<string, unknown> {
  if (content.data && typeof content.data === 'object') return content.data as Record<string, unknown>;
  if (typeof content.dataString === 'string') {
    try {
      const parsed: unknown = JSON.parse(content.dataString);
      if (parsed && typeof parsed === 'object') return parsed as Record<string, unknown>;
    } catch {
      // Not JSON: no data.
    }
  }
  return {};
}
