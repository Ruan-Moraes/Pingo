import { KV_KEYS, kvStore } from './kvStore';

/** One-time UI hints ("hold a container…") remembered on device. */
type HintId = 'holdContainer';

export function isHintSeen(id: HintId): boolean {
  return Boolean(kvStore.getJson<Record<string, boolean>>(KV_KEYS.UI_HINTS)?.[id]);
}

export function markHintSeen(id: HintId): void {
  const cur = kvStore.getJson<Record<string, boolean>>(KV_KEYS.UI_HINTS) ?? {};
  kvStore.setJson(KV_KEYS.UI_HINTS, { ...cur, [id]: true });
}
