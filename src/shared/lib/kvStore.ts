/**
 * Synchronous Key-Value Store (`RNF-002`, `RNF-013`).
 * Uses `expo-sqlite/kv-store` (JSI synchronous C++ backed) on device,
 * with automatic in-memory fallback when running in Jest/Node tests.
 */
const memoryFallback = new Map<string, string>();

let nativeStorage: {
  getItemSync(key: string): string | null;
  setItemSync(key: string, value: string): void;
  removeItemSync(key: string): boolean;
  clearSync(): boolean;
} | null = null;

function getBackend() {
  if (nativeStorage) return nativeStorage;
  if (typeof process !== 'undefined' && process.env?.JEST_Worker_ID) {
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-sqlite/kv-store');
    const store = mod?.Storage ?? mod?.default;
    if (store && typeof store.getItemSync === 'function') {
      nativeStorage = store;
      return nativeStorage;
    }
  } catch {
    // Fallback to memory store in non-native environments
  }
  return null;
}

export const kvStore = {
  getString(key: string): string | null {
    const backend = getBackend();
    if (backend) {
      try {
        return backend.getItemSync(key);
      } catch {
        return memoryFallback.get(key) ?? null;
      }
    }
    return memoryFallback.get(key) ?? null;
  },

  setString(key: string, value: string): void {
    memoryFallback.set(key, value);
    const backend = getBackend();
    if (backend) {
      try {
        backend.setItemSync(key, value);
      } catch {
        // Ignore if native storage unavailable in test env
      }
    }
  },

  getJson<T>(key: string): T | null {
    const raw = this.getString(key);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  },

  setJson<T>(key: string, value: T): void {
    this.setString(key, JSON.stringify(value));
  },

  remove(key: string): void {
    memoryFallback.delete(key);
    const backend = getBackend();
    if (backend) {
      try {
        backend.removeItemSync(key);
      } catch {
        // Ignore
      }
    }
  },

  clearAll(): void {
    memoryFallback.clear();
    const backend = getBackend();
    if (backend) {
      try {
        backend.clearSync();
      } catch {
        // Ignore
      }
    }
  },
};

export const KV_KEYS = {
  BOOT_PREFS: 'hydrotempo.boot_prefs.v1',
  ACTIVE_WORKOUT_CHECKPOINT: 'hydrotempo.active_workout_checkpoint.v1',
  RECENT_QUICK_TIMERS: 'hydrotempo.recent_quick_timers.v1',
  UI_HINTS: 'hydrotempo.ui_hints.v1',
  /** Signature of each `hid_*` reminder last scheduled, to reschedule only what changed. */
  HYDRATION_SCHEDULE: 'hydrotempo.hydration_schedule.v1',
  /** The running focus (Pomodoro) cycle, so it survives the app being killed. */
  ACTIVE_FOCUS_CHECKPOINT: 'hydrotempo.active_focus_checkpoint.v1',
  /** Task picked for the next focus session. */
  FOCUS_SELECTED_TASK: 'hydrotempo.focus_selected_task.v1',
} as const;
