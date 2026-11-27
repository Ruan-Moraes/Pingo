import { Check, Droplet, Info, Moon, Trash2, type LucideIcon } from '@/shared/ui/icons';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { tabular } from '@/shared/theme/scale';
import { useTheme } from '@/shared/theme/ThemeContext';
import { getAccessibleOnColor } from '@/shared/theme/tokens';
import { Txt } from './Txt';

/**
 * "Island" notification (prototype `.a-snack`): black pill born from the top center (Dynamic Island),
 * same in both themes, 5 s with a progress line, swipe up to dismiss, optional Undo.
 */
export type IslandTone = 'water' | 'success' | 'neutral' | 'danger';
export interface IslandMessage {
  title: string;
  sub?: string;
  tone?: IslandTone;
  icon?: LucideIcon;
  onUndo?: () => void;
  undoLabel?: string;
  /** Narrow variant used over the workout player. */
  compact?: boolean;
}

/** Stable for the app's lifetime: screens that only `show()` never re-render when a toast opens or closes. */
interface Actions {
  show: (m: IslandMessage) => void;
  hide: () => void;
  registerHost: (id: number) => () => void;
}
/** Changes with every toast: read only by IslandHost. */
interface State {
  current: (IslandMessage & { id: number }) | null;
  topHost: number;
}

const IslandActionsContext = createContext<Actions | null>(null);
const IslandStateContext = createContext<State>({ current: null, topHost: 0 });
const DURATION = 5000;
let hostCounter = 0;

const TONE_ICON: Record<IslandTone, LucideIcon> = { water: Droplet, success: Check, neutral: Info, danger: Trash2 };
export const IslandIcons = { Droplet, Check, Info, Moon, Trash2 };

export function IslandProvider({ children }: { children: React.ReactNode }) {
  const [current, setCurrent] = useState<State['current']>(null);
  const [hosts, setHosts] = useState<number[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seq = useRef(0);

  const hide = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    setCurrent(null);
  }, []);
  const show = useCallback(
    (m: IslandMessage) => {
      if (timer.current) clearTimeout(timer.current);
      seq.current += 1;
      setCurrent({ ...m, id: seq.current });
      timer.current = setTimeout(hide, DURATION);
    },
    [hide],
  );
  const registerHost = useCallback((id: number) => {
    setHosts((h) => [...h, id]);
    return () => setHosts((h) => h.filter((x) => x !== id));
  }, []);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  const actions = useMemo(() => ({ show, hide, registerHost }), [show, hide, registerHost]);
  const topHost = hosts[hosts.length - 1] ?? 0;
  const state = useMemo(() => ({ current, topHost }), [current, topHost]);
  return (
    <IslandActionsContext.Provider value={actions}>
      <IslandStateContext.Provider value={state}>{children}</IslandStateContext.Provider>
    </IslandActionsContext.Provider>
  );
}

const noop = () => undefined;

export function useIsland() {
  const ctx = useContext(IslandActionsContext);
  return useMemo(() => ({ show: ctx?.show ?? noop, hide: ctx?.hide ?? noop }), [ctx?.show, ctx?.hide]);
}

/**
 * Renders the island. Mount one at the root and one inside every native modal screen (player):
 * only the most recently mounted host draws, so the toast is never hidden behind a modal.
 */
export function IslandHost() {
  const actions = useContext(IslandActionsContext);
  const { current, topHost } = useContext(IslandStateContext);
  // Ids grow with mount order, so the last mounted host (e.g. inside a native modal) is on top.
  const [hostId] = useState(() => ++hostCounter);
  const register = actions?.registerHost;
  useEffect(() => (register ? register(hostId) : undefined), [register, hostId]);

  // Messages stay mounted while they animate out: hiding (timeout, swipe, undo) or being replaced by a
  // new message marks the old one as leaving instead of removing it at once.
  const [items, setItems] = useState<{ msg: IslandMessage & { id: number }; leaving: boolean }[]>([]);
  const [seenId, setSeenId] = useState<number | null>(null);
  const curId = current?.id ?? null;
  if (curId !== seenId) {
    setSeenId(curId);
    setItems((prev) => [...prev.map((i) => (i.leaving ? i : { ...i, leaving: true })), ...(current ? [{ msg: current, leaving: false }] : [])]);
  }
  const onExited = useCallback((id: number) => setItems((prev) => prev.filter((i) => i.msg.id !== id)), []);

  if (!actions || hostId !== topHost || !items.length) return null;
  return (
    <>
      {items.map((i) => (
        <IslandView key={i.msg.id} msg={i.msg} leaving={i.leaving} onHide={actions.hide} onExited={onExited} />
      ))}
    </>
  );
}

function IslandView({
  msg,
  leaving,
  onHide,
  onExited,
}: {
  msg: IslandMessage & { id: number };
  leaving: boolean;
  onHide: () => void;
  onExited: (id: number) => void;
}) {
  const { tokens } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const c = tokens.c;
  const tone = msg.tone ?? 'neutral';
  const toneColor = { water: c.water, success: c.success, danger: c.danger, neutral: null }[tone];
  const Icon = msg.icon ?? TONE_ICON[tone];
  const iconBg = toneColor ?? 'rgba(255,255,255,0.14)';
  const iconFg = toneColor ? getAccessibleOnColor(toneColor) : '#F4F6F8';

  const sx = useSharedValue(reduce ? 1 : 0.42);
  const sy = useSharedValue(reduce ? 1 : 0.62);
  const drag = useSharedValue(0);
  const progress = useSharedValue(1);
  const inner = useSharedValue(reduce ? 1 : 0);
  const fade = useSharedValue(1);
  const lift = useSharedValue(0);

  useEffect(() => {
    if (!reduce) {
      sx.value = withSpring(1, { damping: 14, stiffness: 180 });
      sy.value = withSpring(1, { damping: 14, stiffness: 180 });
      inner.value = withTiming(1, { duration: 300 });
    }
    progress.value = withTiming(0, { duration: DURATION, easing: Easing.linear });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Exit: the reverse of the entrance — content fades, then the pill shrinks back up into the island.
  // After a swipe it keeps travelling up in the swipe direction instead.
  useEffect(() => {
    if (!leaving) return;
    const id = msg.id;
    const d = reduce ? 0 : 240;
    inner.set(withTiming(0, { duration: reduce ? 0 : 110 }));
    if (drag.get() < -4) {
      drag.set(withTiming(-140, { duration: d, easing: Easing.in(Easing.quad) }));
    } else {
      sx.set(withTiming(0.42, { duration: d, easing: Easing.in(Easing.cubic) }));
      sy.set(withTiming(0.62, { duration: d, easing: Easing.in(Easing.cubic) }));
      lift.set(withTiming(-10, { duration: d, easing: Easing.in(Easing.cubic) }));
    }
    fade.set(
      withTiming(0, { duration: d, easing: Easing.in(Easing.quad) }, (finished) => {
        if (finished) runOnJS(onExited)(id);
      }),
    );
  }, [leaving, reduce, msg.id, onExited, inner, drag, sx, sy, lift, fade]);

  const pan = Gesture.Pan()
    .onUpdate((e) => {
      drag.set(Math.min(0, e.translationY));
    })
    .onEnd((e) => {
      if (e.translationY < -12) runOnJS(onHide)();
      else drag.set(withTiming(0, { duration: 150 }));
    });

  const shell = useAnimatedStyle(() => ({
    opacity: fade.get(),
    transform: [{ translateY: drag.get() + lift.get() }, { scaleX: sx.get() }, { scaleY: sy.get() }],
  }));
  const innerStyle = useAnimatedStyle(() => ({ opacity: inner.value }));
  const bar = useAnimatedStyle(() => ({ transform: [{ scaleX: progress.value }] }));

  // Just under the status bar / Dynamic Island, so the system clock and icons stay readable.
  const top = Math.max(8, insets.top + 4);

  return (
    // A leaving island ignores touches so the one replacing it (or the screen) gets them.
    <View pointerEvents={leaving ? 'none' : 'box-none'} style={{ position: 'absolute', top, left: 0, right: 0, alignItems: 'center', zIndex: 1000, elevation: 1000 }}>
      <GestureDetector gesture={pan}>
        <Animated.View
          accessibilityLiveRegion="polite"
          accessibilityRole="alert"
          style={[
            {
              width: msg.compact ? 260 : '92%',
              maxWidth: 440,
              backgroundColor: '#000000',
              borderRadius: 26,
              padding: 9,
              paddingRight: msg.onUndo ? 9 : 18,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              overflow: 'hidden',
              shadowColor: '#000',
              shadowOpacity: 0.45,
              shadowRadius: 17,
              shadowOffset: { width: 0, height: 14 },
              elevation: 12,
            },
            shell,
          ]}
        >
          <Animated.View style={[{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }, innerStyle]}>
            <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: iconBg, alignItems: 'center', justifyContent: 'center' }}>
              <Icon size={17} color={iconFg} strokeWidth={2} />
            </View>
            <View style={{ flex: 1, minWidth: 0, paddingRight: 4 }}>
              <Txt variant="calloutStrong" style={{ color: '#F4F6F8' }}>
                {msg.title}
              </Txt>
              {msg.sub ? (
                <Txt variant="footnote" style={[{ color: 'rgba(244,246,248,0.62)' }, tabular]}>
                  {msg.sub}
                </Txt>
              ) : null}
            </View>
            {msg.onUndo ? (
              <Pressable
                onPress={() => {
                  msg.onUndo?.();
                  onHide();
                }}
                accessibilityRole="button"
                testID="island-undo"
                style={({ pressed }) => ({
                  borderRadius: 999,
                  backgroundColor: pressed ? 'rgba(255,255,255,0.24)' : 'rgba(255,255,255,0.14)',
                  paddingVertical: 8,
                  paddingHorizontal: 13,
                })}
              >
                <Txt variant="footnoteStrong" style={{ color: '#FFFFFF' }}>
                  {msg.undoLabel ?? t('common.undo')}
                </Txt>
              </Pressable>
            ) : null}
          </Animated.View>
          {!reduce ? (
            <Animated.View
              style={[
                { position: 'absolute', left: 22, right: 22, bottom: 0, height: 2, borderRadius: 1, backgroundColor: 'rgba(255,255,255,0.28)', transformOrigin: 'left' },
                bar,
              ]}
            />
          ) : null}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}
