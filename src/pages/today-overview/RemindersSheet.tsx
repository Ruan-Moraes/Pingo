import { useRouter } from 'expo-router';
import { Bell, BellOff, Moon, SlidersHorizontal } from '@/shared/ui/icons';
import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useHydroTempoStore } from '@/app/store/useHydroTempoStore';
import { useShallow } from 'zustand/react/shallow';
import { computeHydrationReminderTimestamps } from '@/features/schedule-hydration-reminders';
import { useFormat } from '@/shared/lib/useFormat';
import { radius } from '@/shared/theme/scale';
import { isRemindersPaused } from '@/shared/lib/reminders';
import { useTheme } from '@/shared/theme/ThemeContext';
import { Button, Segmented, Sheet, Tile, Toggle, Txt, useIsland } from '@/shared/ui/kit';

const INTERVALS = [30, 45, 60, 90, 120];

/**
 * Reminders sheet: on/off in the header, status card, today's schedule, interval quick choices and
 * "Pausar hoje" / "Mais opções" side by side (prototype `SHEETS.rem`).
 */
export function RemindersSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { tokens } = useTheme();
  const c = tokens.c;
  const f = useFormat();
  const island = useIsland();
  const {
    settings,
    nextReminderAt,
    profile,
    todayHydration: h,
    containers,
    saveSettings,
    pauseRemindersUntilTomorrow,
    resumeReminders,
  } = useHydroTempoStore(
    useShallow((s) => ({
      settings: s.settings,
      nextReminderAt: s.nextReminderAt,
      profile: s.profile,
      todayHydration: s.todayHydration,
      containers: s.containers,
      saveSettings: s.saveSettings,
      pauseRemindersUntilTomorrow: s.pauseRemindersUntilTomorrow,
      resumeReminders: s.resumeReminders,
    })),
  );

  const paused = isRemindersPaused(settings.remindersPausedUntil);
  const off = !settings.remindersEnabled;

  const agenda = useMemo(() => {
    if (!visible || off || paused) return [] as Date[];
    const now = new Date();
    const end = new Date(now);
    end.setHours(23, 59, 59, 0);
    const computed = computeHydrationReminderTimestamps({
      now,
      profile,
      settings,
      todayRemainingMl: h.remainingMl,
      todayGoalMet: h.goalMet,
      defaultCupMl: containers[0]?.capacityMl ?? 250,
    }).filter((d) => d.getTime() <= end.getTime());
    // The first item is the reminder actually scheduled, so this list matches Hoje.
    if (!nextReminderAt || nextReminderAt.getTime() > end.getTime()) return computed;
    return [nextReminderAt, ...computed.filter((d) => d.getTime() > nextReminderAt.getTime() + 10 * 60_000)];
  }, [visible, off, paused, profile, settings, h.remainingMl, h.goalMet, containers, nextReminderAt]);

  const shown = agenda.slice(0, 4);
  const more = agenda.length - shown.length;
  const next = agenda[0];

  const statusTitle = off
    ? t('ui.reminders.off')
    : paused
      ? t('ui.reminders.paused')
      : next
        ? t('ui.reminders.nextAt', { time: f.time(next) })
        : t('ui.reminders.none');
  const statusSub = off
    ? t('ui.reminders.offSub')
    : paused
      ? t('ui.reminders.pausedSub')
      : h.goalMet
        ? t('ui.reminders.goalReached')
        : t('ui.reminders.leftToGoal', { volume: f.vol(h.remainingMl) });

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('ui.reminders.title')}
      testID="reminders-sheet"
      headerRight={
        <View style={{ paddingTop: 2 }}>
          <Toggle
            value={!off}
            label={t('ui.reminders.toggleA11y')}
            onChange={(v) =>
              void saveSettings({
                remindersEnabled: v,
                ...(v ? { remindersPausedUntil: null } : {}),
              })
            }
            testID="reminders-toggle"
          />
        </View>
      }
    >
      <View
        style={{
          flexDirection: 'row',
          gap: 12,
          alignItems: 'center',
          backgroundColor: c.sunken,
          borderRadius: radius.l,
          padding: 14,
        }}
      >
        <Tile
          icon={off ? BellOff : paused ? Moon : Bell}
          bg={off || paused ? c.canvas : c.waterSoft}
          fg={off || paused ? c.text3 : c.water}
          size={42}
          iconSize={22}
        />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt variant="headline" num>
            {statusTitle}
          </Txt>
          <Txt variant="footnote" tone="secondary">
            {statusSub}
          </Txt>
        </View>
      </View>

      {off || paused ? (
        <View style={{ marginTop: 16 }}>
          <Button
            label={off ? t('ui.reminders.enable') : t('ui.reminders.resume')}
            icon={Bell}
            block
            onPress={() => {
              if (off)
                void saveSettings({
                  remindersEnabled: true,
                  remindersPausedUntil: null,
                });
              else {
                void resumeReminders();
                island.show({
                  title: t('ui.reminders.resumedToast'),
                  tone: 'success',
                  icon: Bell,
                });
              }
            }}
          />
        </View>
      ) : (
        <>
          <View style={{ marginTop: 18 }}>
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'baseline',
                marginBottom: 8,
              }}
            >
              <Txt variant="footnote" tone="secondary">
                {t('ui.reminders.agenda')}
              </Txt>
              <Txt variant="footnote" tone="tertiary">
                {t(`ui.reminders.strategy.${settings.reminderStrategy}`)}
              </Txt>
            </View>
            <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
              {shown.length === 0 ? (
                <Txt variant="footnote" tone="tertiary">
                  {t('ui.reminders.none')}
                </Txt>
              ) : (
                shown.map((d, i) => (
                  <View
                    key={d.getTime()}
                    style={{
                      paddingVertical: 6,
                      paddingHorizontal: 10,
                      borderRadius: radius.s,
                      backgroundColor: i === 0 ? c.waterSoft : c.sunken,
                    }}
                  >
                    <Txt variant="footnoteStrong" num style={{ color: i === 0 ? c.water : c.text2 }}>
                      {f.time(d)}
                    </Txt>
                  </View>
                ))
              )}
              {more > 0 ? (
                <Txt variant="footnote" tone="tertiary" style={{ paddingHorizontal: 4 }}>
                  +{more}
                </Txt>
              ) : null}
            </View>
          </View>
          {settings.reminderStrategy !== 'CUSTOM_TIMES' ? (
            <View style={{ marginTop: 18 }}>
              <Txt variant="footnote" tone="secondary" style={{ marginBottom: 8 }}>
                {t('ui.reminders.interval')}
              </Txt>
              <Segmented
                options={INTERVALS.map((v) => ({ value: v, label: String(v) }))}
                value={INTERVALS.includes(settings.reminderIntervalMin) ? settings.reminderIntervalMin : -1}
                onChange={(v) =>
                  void saveSettings({
                    reminderIntervalMin: v,
                    reminderStrategy: 'FIXED_INTERVAL',
                  })
                }
                unit={t('ui.reminders.minutes')}
              />
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 20 }}>
            <View style={{ flex: 1 }}>
              <Button
                label={t('ui.reminders.pauseToday')}
                kind="tonal"
                icon={Moon}
                block
                onPress={() => {
                  void pauseRemindersUntilTomorrow();
                  onClose();
                  island.show({
                    title: t('ui.reminders.pausedToast'),
                    tone: 'neutral',
                    icon: Moon,
                    onUndo: () => void resumeReminders(),
                  });
                }}
              />
            </View>
            <Button
              label={t('ui.reminders.moreOptions')}
              kind="plain"
              icon={SlidersHorizontal}
              onPress={() => {
                onClose();
                router.push('/settings/hydration');
              }}
            />
          </View>
        </>
      )}
    </Sheet>
  );
}
