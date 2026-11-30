import type { LucideIcon } from '@/shared/ui/icons';
import React, { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  BackHandler,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { radius } from '@/shared/theme/scale';
import { useTheme } from '@/shared/theme/ThemeContext';
import { Button } from './controls';
import { SurfaceContext, Tile } from './layout';
import { Txt } from './Txt';

/* ---------- Portal ----------
 * Sheets render in an in-app overlay instead of a native <Modal>: no native window is created on open
 * (that cost a few frames on Android), and the close can animate without swallowing the next tap.
 * Like the Island, the most recently mounted host draws, so a sheet opened inside a native modal
 * screen (the player) shows inside it.
 */
interface PortalActions {
  set: (key: string, node: React.ReactNode | null) => void;
  registerHost: (id: number) => () => void;
}
const SheetPortalActions = createContext<PortalActions | null>(null);
const SheetPortalState = createContext<{ entries: { key: string; node: React.ReactNode }[]; topHost: number }>({ entries: [], topHost: 0 });
let sheetHostCounter = 0;

export function SheetPortalProvider({ children }: { children: React.ReactNode }) {
  const [entries, setEntries] = useState<{ key: string; node: React.ReactNode }[]>([]);
  const [hosts, setHosts] = useState<number[]>([]);
  const set = useCallback((key: string, node: React.ReactNode | null) => {
    setEntries((prev) => {
      const i = prev.findIndex((e) => e.key === key);
      if (node == null) return i < 0 ? prev : prev.filter((e) => e.key !== key);
      if (i < 0) return [...prev, { key, node }];
      const next = [...prev];
      next[i] = { key, node };
      return next;
    });
  }, []);
  const registerHost = useCallback((id: number) => {
    setHosts((h) => [...h, id]);
    return () => setHosts((h) => h.filter((x) => x !== id));
  }, []);
  const actions = useMemo(() => ({ set, registerHost }), [set, registerHost]);
  const topHost = hosts[hosts.length - 1] ?? 0;
  const state = useMemo(() => ({ entries, topHost }), [entries, topHost]);
  return (
    <SheetPortalActions.Provider value={actions}>
      <SheetPortalState.Provider value={state}>{children}</SheetPortalState.Provider>
    </SheetPortalActions.Provider>
  );
}

/** Draws the open sheets. Mount one at the root and one inside every native modal screen (player). */
export function SheetHost() {
  const actions = useContext(SheetPortalActions);
  const { entries, topHost } = useContext(SheetPortalState);
  const [hostId] = useState(() => ++sheetHostCounter);
  const register = actions?.registerHost;
  useEffect(() => (register ? register(hostId) : undefined), [register, hostId]);
  if (hostId !== topHost || !entries.length) return null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {entries.map((e) => (
        <React.Fragment key={e.key}>{e.node}</React.Fragment>
      ))}
    </View>
  );
}

type SheetProps = {
  visible: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
  /** Pinned under the scroll area (primary action). */
  footer?: React.ReactNode;
  testID?: string;
};

/**
 * Bottom sheet (prototype `.a-sheet`): slides up on open and down on close, drag the grabber/header down to
 * close, closes on scrim tap and Android back. Stays mounted only while visible or animating out.
 */
export function Sheet(props: SheetProps) {
  const portal = useContext(SheetPortalActions);
  const key = useId();
  const [mounted, setMounted] = useState(props.visible);
  if (props.visible && !mounted) setMounted(true);
  const onExited = useCallback(() => setMounted(false), []);
  const node = mounted ? <SheetView {...props} onExited={onExited} /> : null;
  // Re-sent on every render so the overlay always shows the latest content.
  useLayoutEffect(() => {
    portal?.set(key, node);
  });
  useEffect(() => () => portal?.set(key, null), [portal, key]);
  // Without a provider (tests), draw in place.
  return portal ? null : node;
}

function SheetView({ visible, onClose, onExited, title, description, headerRight, children, footer, testID }: SheetProps & { onExited: () => void }) {
  const { tokens } = useTheme();
  const { t } = useTranslation();
  const c = tokens.c;
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const reduce = useReducedMotion();
  const y = useSharedValue(40);
  const o = useSharedValue(0);
  const drag = useSharedValue(0);
  // With the keyboard up it covers the home indicator / navigation bar, so the sheet drops that inset
  // and keeps only a small gap above the keys.
  const [keyboardUp, setKeyboardUp] = useState(() => Keyboard.isVisible());
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboardUp(true));
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboardUp(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  useEffect(() => {
    if (visible) {
      y.value = withTiming(0, { duration: reduce ? 0 : 250, easing: Easing.out(Easing.cubic) });
      o.value = withTiming(1, { duration: reduce ? 0 : 200 });
    } else {
      const d = reduce ? 0 : 180;
      y.value = withTiming(120, { duration: d, easing: Easing.in(Easing.cubic) });
      o.value = withTiming(0, { duration: d }, (finished) => {
        if (finished) runOnJS(onExited)();
      });
    }
    // Shared values are stable; only `visible` drives the transition.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  // Android back closes the top sheet first (handlers run newest-first).
  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [visible, onClose]);

  const pan = Gesture.Pan()
    .activeOffsetY(8)
    .onBegin(() => {
      drag.value = 0;
    })
    .onUpdate((e) => {
      drag.value = Math.max(0, e.translationY);
    })
    .onEnd((e) => {
      if (e.translationY > 90 || e.velocityY > 900) {
        runOnJS(onClose)();
      } else {
        drag.value = withTiming(0, { duration: 160 });
      }
    });

  const sheetStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, o.value * 1.4),
    transform: [{ translateY: y.value + drag.value }],
  }));
  const scrimStyle = useAnimatedStyle(() => ({ opacity: o.value }));

  return (
    // While closing, touches go through to the screen: the next tap is never swallowed.
    <View style={StyleSheet.absoluteFill} pointerEvents={visible ? 'auto' : 'none'}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.scrim }, scrimStyle]}>
        <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('common.close')} />
      </Animated.View>
      {/* `padding` on Android too: with edge-to-edge the window no longer resizes for the keyboard. */}
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: 'flex-end' }} pointerEvents="box-none">
        <Animated.View
          accessibilityViewIsModal
          testID={visible ? testID : undefined}
          style={[
            {
              backgroundColor: c.surface,
              borderTopLeftRadius: radius.xl,
              borderTopRightRadius: radius.xl,
              maxHeight: height * 0.84,
              paddingBottom: keyboardUp ? 12 : Math.max(insets.bottom, 12) + 18,
            },
            sheetStyle,
          ]}
        >
          <GestureDetector gesture={pan}>
            <View style={{ paddingTop: 8, paddingHorizontal: 18 }}>
              <View style={[styles.grab, { backgroundColor: c.line }]} />
              {title ? (
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Txt variant="title3" accessibilityRole="header" style={{ marginBottom: 4 }}>
                      {title}
                    </Txt>
                    {description ? (
                      <Txt variant="callout" tone="secondary" oneLine={false} style={{ marginBottom: 14 }}>
                        {description}
                      </Txt>
                    ) : (
                      <View style={{ height: 10 }} />
                    )}
                  </View>
                  {headerRight}
                </View>
              ) : null}
            </View>
          </GestureDetector>
          <SurfaceContext.Provider value="sheet">
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 18 }} bounces={false}>
              {children}
            </ScrollView>
            {footer ? <View style={{ paddingHorizontal: 18, paddingTop: 12 }}>{footer}</View> : null}
          </SurfaceContext.Provider>
        </Animated.View>
      </KeyboardAvoidingView>
    </View>
  );
}

/** Confirmation sheet (prototype `C.confirm`), replaces `Alert.alert` for destructive actions. */
export function ConfirmSheet({
  visible,
  onClose,
  icon,
  tone = 'neutral',
  title,
  body,
  confirmLabel,
  cancelLabel,
  onConfirm,
  testID,
}: {
  visible: boolean;
  onClose: () => void;
  icon: LucideIcon;
  tone?: 'neutral' | 'danger';
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
  testID?: string;
}) {
  const { tokens } = useTheme();
  const { t } = useTranslation();
  const c = tokens.c;
  const danger = tone === 'danger';
  return (
    <Sheet visible={visible} onClose={onClose} testID={testID}>
      <View style={{ alignItems: 'center', paddingTop: 6, paddingHorizontal: 4 }}>
        <View style={{ marginBottom: 12 }}>
          <Tile icon={icon} bg={danger ? c.dangerSoft : c.sunken} fg={danger ? c.danger : c.text} size={52} iconSize={24} r={16} />
        </View>
        <Txt variant="title3" oneLine={false} style={{ textAlign: 'center', marginBottom: 4 }}>
          {title}
        </Txt>
        <Txt variant="callout" tone="secondary" oneLine={false} style={{ textAlign: 'center', marginBottom: 14 }}>
          {body}
        </Txt>
      </View>
      <View style={{ gap: 8, marginTop: 4 }}>
        <Button
          label={confirmLabel}
          kind={danger ? 'dangerSolid' : 'primary'}
          block
          onPress={() => {
            onConfirm();
            onClose();
          }}
          testID={testID ? `${testID}-confirm` : undefined}
        />
        <Button label={cancelLabel ?? t('common.cancel')} kind="plain" block onPress={onClose} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  grab: { width: 36, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: 10 },
});
