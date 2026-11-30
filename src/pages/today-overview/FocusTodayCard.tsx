import { router } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useShallow } from 'zustand/react/shallow';
import { useFocusStore } from '@/app/store/useFocusStore';
import { clock } from '@/pages/focus-timer/useFocusText';
import { useTheme } from '@/shared/theme/ThemeContext';
import { Play } from '@/shared/ui/icons';
import { Button, Card, Ring, Section, Txt } from '@/shared/ui/kit';

/** Today › "Focus today": progress against the daily goal and a one-tap start. */
export function FocusTodayCard() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const c = tokens.c;
  const { today, state, phase, remainingMs, start } = useFocusStore(
    useShallow((s) => ({
      today: s.today,
      state: s.snapshot.state,
      phase: s.snapshot.phase,
      remainingMs: s.snapshot.remainingMs,
      start: s.start,
    })),
  );
  const running = state !== 'IDLE';
  return (
    <Section title={t('ui.focus.card.title')}>
      <Card onPress={() => router.navigate('/(tabs)/focus')} testID="today-focus-card">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <Ring progress={today.goal > 0 ? today.completed / today.goal : 0} size={44} stroke={5} color={c.focus} track={c.sunken}>
            <Txt variant="footnoteStrong" num>{today.completed}</Txt>
          </Ring>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt variant="calloutStrong">
              {running
                ? t('ui.focus.card.running', { phase: t(`ui.focus.phase.${phase}`), time: clock(remainingMs) })
                : today.completed >= today.goal
                  ? t('ui.focus.today.goalMet')
                  : t('ui.focus.today.value', { done: today.completed, goal: today.goal })}
            </Txt>
            <Txt variant="footnote" tone="secondary">{t('ui.focus.today.minutes', { min: Math.round(today.focusMs / 60_000) })}</Txt>
          </View>
          {!running ? (
            <Button
              size="sm"
              icon={Play}
              label={t('ui.focus.card.start')}
              color={c.focus}
              testID="today-focus-start"
              onPress={() => {
                start();
                router.navigate('/(tabs)/focus');
              }}
            />
          ) : null}
        </View>
      </Card>
    </Section>
  );
}
