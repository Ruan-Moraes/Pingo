import { Stack, ThemeProvider, useRouter, useSegments } from 'expo-router';
import { NavigationBar } from 'expo-navigation-bar';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import React, { useEffect, useMemo } from 'react';
import { ActivityIndicator, AppState, Appearance, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { buildNavigationTheme, fadeScreenOptions, stackScreenOptions } from '@/app/navigation/transitions';
import { FocusRuntime } from './FocusRuntime';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useShallow } from 'zustand/react/shallow';
import { useHydroTempoStore } from '@/app/store/useHydroTempoStore';
import { redrawHydroWidgets } from '@/features/home-screen-widget';
import '@/shared/i18n';
import { AppThemeProvider, useTheme } from '@/shared/theme/ThemeContext';
import { IslandHost, IslandProvider, SheetHost, SheetPortalProvider } from '@/shared/ui/kit';

function NavigationContent() {
  const { tokens, scheme } = useTheme();
  const router = useRouter();
  const segments = useSegments();
  const isReady = useHydroTempoStore((s) => s.isReady);
  const onboardingCompleted = useHydroTempoStore((s) => s.settings.onboardingCompleted);
  const reduceMotion = useReducedMotion();
  const navigationTheme = useMemo(() => buildNavigationTheme(tokens, scheme), [tokens, scheme]);
  const stackOptions = useMemo(() => stackScreenOptions(tokens.c.canvas, reduceMotion), [tokens.c.canvas, reduceMotion]);
  const fadeOptions = useMemo(() => fadeScreenOptions(reduceMotion), [reduceMotion]);

  // The native window shows through while screens animate (and behind the iOS modal): keep it on the theme's
  // canvas instead of the default white.
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(tokens.c.canvas);
  }, [tokens.c.canvas]);

  useEffect(() => {
    if (!isReady) return;
    const inOnboarding = segments[0] === 'onboarding';
    if (!onboardingCompleted && !inOnboarding) {
      router.replace('/onboarding');
    }
  }, [isReady, onboardingCompleted, segments, router]);

  // A tapped notification opens the screen it belongs to, once navigation is ready.
  const pendingNotificationOpen = useHydroTempoStore((s) => s.pendingNotificationOpen);
  useEffect(() => {
    if (!isReady || !onboardingCompleted || !pendingNotificationOpen) return;
    const { activePlan, clearPendingNotificationOpen } = useHydroTempoStore.getState();
    clearPendingNotificationOpen();
    if (pendingNotificationOpen === 'workout') {
      // The player is already on screen while a plan runs; otherwise show the workouts tab.
      if (!activePlan) router.navigate('/(tabs)/workouts');
    } else if (pendingNotificationOpen === 'focus') {
      router.navigate('/(tabs)/focus');
    } else {
      router.navigate('/');
    }
  }, [isReady, onboardingCompleted, pendingNotificationOpen, router]);

  if (!isReady) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: tokens.c.canvas,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <ActivityIndicator size="large" color={tokens.c.accent} />
      </View>
    );
  }

  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      {/* Android, 3-button navigation: no translucent contrast band (enforceContrast: false in app.json), so the
          tab bar shows through the transparent bar; the buttons follow the app theme instead. */}
      <NavigationBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <ThemeProvider value={navigationTheme}>
        <Stack screenOptions={stackOptions}>
          {/* Reached with router.replace (from onboarding and the workout summary): cross-fade in. */}
          <Stack.Screen name="(tabs)" options={fadeOptions} />
          <Stack.Screen name="onboarding" options={{ ...fadeOptions, gestureEnabled: false }} />
          <Stack.Screen name="workouts/player" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
          <Stack.Screen name="workouts/summary/[sessionId]" options={{ ...fadeOptions, gestureEnabled: false }} />
        </Stack>
        <FocusRuntime />
        {/* Sheets under the Island, so a toast fired from a sheet stays visible. */}
        <SheetHost />
        <IslandHost />
      </ThemeProvider>
    </>
  );
}

export function AppRootProvider() {
  // Only the theme inputs: subscribing to the whole store re-rendered (and re-themed) the entire app on every change.
  const theme = useHydroTempoStore(
    useShallow((s) => ({
      themeMode: s.settings.themeMode,
      paletteId: s.settings.paletteId,
      customPrimaryHex: s.settings.customPrimaryHex,
      customAccentHex: s.settings.customAccentHex,
      customHydrationHex: s.settings.customHydrationHex,
      timerPrepHex: s.settings.timerPrepHex,
      timerWorkHex: s.settings.timerWorkHex,
      timerRestHex: s.settings.timerRestHex,
      timerTransitionHex: s.settings.timerTransitionHex,
      timerDoneHex: s.settings.timerDoneHex,
    })),
  );
  const bootstrap = useHydroTempoStore((s) => s.bootstrap);
  const refreshAll = useHydroTempoStore((s) => s.refreshAll);
  const reconcileNotificationsNow = useHydroTempoStore((s) => s.reconcileNotificationsNow);
  const themeMode = theme.themeMode;
  // useShallow keeps `theme` referentially stable while its fields are equal, so this only rebuilds on real changes.
  const preferences = useMemo(() => {
    const { themeMode: _mode, ...prefs } = theme;
    return prefs;
  }, [theme]);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  // Reconcile logical day rollover & notification window whenever app returns to foreground (`RN-014`, `RN-026`)
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && useHydroTempoStore.getState().isReady) {
        refreshAll();
        void reconcileNotificationsNow();
      }
    });
    return () => sub.remove();
  }, [refreshAll, reconcileNotificationsNow]);

  // The Android widgets take the device's light or dark palette when they are drawn: redraw them when the
  // system theme changes while the app is alive (they also redraw on every data update).
  useEffect(() => {
    const sub = Appearance.addChangeListener(() => redrawHydroWidgets());
    return () => sub.remove();
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AppThemeProvider themeMode={themeMode} preferences={preferences}>
          <IslandProvider>
            <SheetPortalProvider>
              <NavigationContent />
            </SheetPortalProvider>
          </IslandProvider>
        </AppThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
