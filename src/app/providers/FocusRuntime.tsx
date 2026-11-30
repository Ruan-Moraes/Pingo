import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useFocusStore } from '@/app/store/useFocusStore';
import { useHydroTempoStore } from '@/app/store/useHydroTempoStore';

const KEEP_AWAKE_TAG = 'hydrotempo-focus';

/**
 * Drives the focus cycle while the app is alive, whatever tab is on screen: ticks once a second while a
 * phase runs, catches up on return to the foreground, counts leaving the app in strict mode and keeps the
 * screen on when asked. Mounted only while the Focus module is enabled.
 */
export function FocusRuntime() {
  const isReady = useHydroTempoStore((s) => s.isReady);
  const running = useFocusStore((s) => s.snapshot.state === 'RUNNING');
  const active = useFocusStore((s) => s.snapshot.state !== 'IDLE');
  const keepAwake = useFocusStore((s) => s.settings.keepAwake);

  useEffect(() => {
    if (isReady) useFocusStore.getState().init();
  }, [isReady]);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => useFocusStore.getState().tick(), 1000);
    return () => clearInterval(id);
  }, [running]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      const focus = useFocusStore.getState();
      if (!focus.ready) return;
      if (state === 'active') focus.tick();
      else if (state === 'background') focus.noteAppLeft();
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!active || !keepAwake) return;
    void activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => undefined);
    return () => {
      void deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => undefined);
    };
  }, [active, keepAwake]);

  return null;
}
