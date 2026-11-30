import { Tabs } from 'expo-router';
import { Brain, CalendarDays, House, SlidersHorizontal, Timer } from '@/shared/ui/icons';
import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, useWindowDimensions } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { tabTransitionOptions } from '@/app/navigation/transitions';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/shared/theme/ThemeContext';

// Tab bar content, top to bottom: top border, bar padding, item padding, icon, label gap, label line, the item's default
// bottom padding (5). The library sizes the bar at 49 + inset, which is less than this, so labels overflowed
// downwards: hidden inside the gesture-bar inset on most phones, but cut off by the screen edge on devices
// that report no bottom inset (e.g. gesture navigation without the hint bar) or with a larger system font.
const BORDER_TOP = 1;
const BAR_PADDING_TOP = 6;
const ITEM_PADDING_TOP = 4;
const ICON_SIZE = 24;
const LABEL_GAP = 3;
const LABEL_LINE = 14;
const ITEM_PADDING_BOTTOM = 5;
/** Breathing room under the labels when the system reports no bottom inset. */
const MIN_BOTTOM_SPACE = 8;
/**
 * Android 3-button navigation reports a tall inset (48 dp) that the buttons fill up to its top edge, so the
 * labels sat right on them. Gesture navigation (a thin handle, smaller inset) and iOS keep the inset as is.
 */
const BUTTON_NAV_MIN_INSET = 40;
const BUTTON_NAV_GAP = 10;

export default function TabsLayout() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const tabTransition = useMemo(() => tabTransitionOptions(tokens.c.canvas, reduceMotion), [tokens.c.canvas, reduceMotion]);
  const bottomSpace =
    insets.bottom <= 0
      ? MIN_BOTTOM_SPACE
      : insets.bottom + (Platform.OS === 'android' && insets.bottom >= BUTTON_NAV_MIN_INSET ? BUTTON_NAV_GAP : 0);
  const contentHeight =
    BORDER_TOP +
    BAR_PADDING_TOP + ITEM_PADDING_TOP + ICON_SIZE + LABEL_GAP + Math.ceil(LABEL_LINE * fontScale) + ITEM_PADDING_BOTTOM;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        // Hidden tabs stay mounted but frozen: they don't re-render (or re-query History/Trends) on every store change.
        freezeOnBlur: true,
        // Short cross-fade between tabs on the theme's canvas (no white behind the fading scenes).
        ...tabTransition,
        // Design system v2: 4 tabs (Água was merged into Hoje; its pages live under Ajustes › Hidratação), plus Foco.
        tabBarActiveTintColor: tokens.c.accent,
        tabBarInactiveTintColor: tokens.c.text3,
        tabBarStyle: {
          backgroundColor: tokens.c.surface,
          borderTopColor: tokens.c.line,
          borderTopWidth: BORDER_TOP,
          paddingTop: BAR_PADDING_TOP,
          paddingBottom: bottomSpace,
          height: contentHeight + bottomSpace,
        },
        tabBarItemStyle: { paddingTop: ITEM_PADDING_TOP },
        tabBarLabelStyle: {
          fontSize: 11,
          lineHeight: LABEL_LINE,
          fontWeight: '600',
          marginTop: LABEL_GAP,
        },
        tabBarIconStyle: { width: ICON_SIZE, height: ICON_SIZE },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t('tabs.today'),
          tabBarButtonTestID: 'tab-today',
          tabBarIcon: ({ color }) => <House color={color} size={24} strokeWidth={2} />,
        }}
      />
      <Tabs.Screen
        name="focus"
        options={{
          title: t('tabs.focus'),
          tabBarButtonTestID: 'tab-focus',
          tabBarIcon: ({ color }) => <Brain color={color} size={24} strokeWidth={2} />,
        }}
      />
      <Tabs.Screen
        name="workouts"
        options={{
          title: t('tabs.workouts'),
          tabBarButtonTestID: 'tab-workouts',
          tabBarIcon: ({ color }) => <Timer color={color} size={24} strokeWidth={2} />,
        }}
      />
      <Tabs.Screen
        name="hydration"
        options={{
          title: t('tabs.hydration'),
          href: null,
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: t('tabs.history'),
          tabBarButtonTestID: 'tab-history',
          tabBarIcon: ({ color }) => <CalendarDays color={color} size={24} strokeWidth={2} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: t('tabs.settings'),
          tabBarButtonTestID: 'tab-settings',
          tabBarIcon: ({ color }) => <SlidersHorizontal color={color} size={24} strokeWidth={2} />,
        }}
      />
    </Tabs>
  );
}
