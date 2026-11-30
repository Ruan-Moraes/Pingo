import { DarkTheme, DefaultTheme, type NativeStackNavigationOptions, type Theme } from 'expo-router';
import type { BottomTabNavigationOptions } from 'expo-router/js-tabs';
import { Easing, Platform } from 'react-native';
import type { ResolvedScheme, SemanticTokens } from '@/shared/theme/tokens';

/**
 * Page transitions, shared by every navigator: short (≈200–250 ms) so a screen change reads as motion
 * without slowing the user down, and off with the system "reduce motion" setting.
 */

/** iOS honours this for `fade` / `fade_from_bottom`; Android uses the native animation's own (short) timing. */
const STACK_DURATION_MS = 240;
const TAB_DURATION_MS = 200;
/** Horizontal drift of a tab scene while it cross-fades, in dp (the built-in `shift` moves 50). */
const TAB_SHIFT_DP = 12;

/**
 * Navigation theme from the app tokens. Without it React Navigation paints its containers (the tabs' scene
 * wrapper, the root behind a transition) with the light default theme: the white flash between pages.
 */
export function buildNavigationTheme(tokens: SemanticTokens, scheme: ResolvedScheme): Theme {
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  return {
    ...base,
    dark: scheme === 'dark',
    colors: {
      ...base.colors,
      primary: tokens.c.accent,
      background: tokens.c.canvas,
      card: tokens.c.surface,
      text: tokens.c.text,
      border: tokens.c.line,
      notification: tokens.c.danger,
    },
  };
}

/**
 * Stack pushes. iOS keeps the native push (it follows the back-swipe finger); Android gets the short Material
 * fade-and-rise (210 ms fade, 8 % rise) instead of the 450 ms system default.
 */
export function stackScreenOptions(canvas: string, reduceMotion: boolean): NativeStackNavigationOptions {
  return {
    headerShown: false,
    contentStyle: { backgroundColor: canvas },
    animation: reduceMotion ? 'none' : Platform.OS === 'android' ? 'fade_from_bottom' : 'default',
    animationDuration: STACK_DURATION_MS,
  };
}

/** For screens reached with `router.replace` (onboarding, workout summary, back to the tabs): a plain cross-fade. */
export function fadeScreenOptions(reduceMotion: boolean): NativeStackNavigationOptions {
  return { animation: reduceMotion ? 'none' : 'fade', animationDuration: STACK_DURATION_MS };
}

/** Tab switches: a quick cross-fade with a slight drift toward the side of the tapped tab. */
export function tabTransitionOptions(canvas: string, reduceMotion: boolean): BottomTabNavigationOptions {
  if (reduceMotion) return { animation: 'none', sceneStyle: { backgroundColor: canvas } };
  return {
    animation: 'fade',
    sceneStyle: { backgroundColor: canvas },
    transitionSpec: {
      animation: 'timing',
      config: { duration: TAB_DURATION_MS, easing: Easing.out(Easing.cubic) },
    },
    sceneStyleInterpolator: ({ current }) => ({
      sceneStyle: {
        opacity: current.progress.interpolate({ inputRange: [-1, 0, 1], outputRange: [0, 1, 0] }),
        transform: [
          {
            translateX: current.progress.interpolate({
              inputRange: [-1, 0, 1],
              outputRange: [-TAB_SHIFT_DP, 0, TAB_SHIFT_DP],
            }),
          },
        ],
      },
    }),
  };
}
