import { Tabs } from 'expo-router';
import { CalendarDays, House, SlidersHorizontal, Timer } from '@/shared/ui/icons';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/shared/theme/ThemeContext';

export default function TabsLayout() {
  const { t } = useTranslation();
  const { tokens } = useTheme();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        // Hidden tabs stay mounted but frozen: they don't re-render (or re-query History/Trends) on every store change.
        freezeOnBlur: true,
        // Design system v2: 4 tabs (Água was merged into Hoje; its pages live under Ajustes › Hidratação).
        tabBarActiveTintColor: tokens.c.accent,
        tabBarInactiveTintColor: tokens.c.text3,
        tabBarStyle: {
          backgroundColor: tokens.c.surface,
          borderTopColor: tokens.c.line,
          borderTopWidth: 1,
          paddingTop: 6,
        },
        tabBarItemStyle: { paddingTop: 4 },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
          marginTop: 3,
        },
        tabBarIconStyle: { width: 24, height: 24 },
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
