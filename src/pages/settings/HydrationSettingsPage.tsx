import { useRouter } from 'expo-router';
import { Bell, BellOff, Coffee, CupSoda } from '@/shared/ui/icons';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TextInput, View } from 'react-native';
import { useHydroTempoStore } from '@/app/store/useHydroTempoStore';
import { useShallow } from 'zustand/react/shallow';
import type { ReminderStrategy } from '@/entities/app-settings';
import { computeHydrationReminderTimestamps, sendTestHydrationNotification } from '@/features/schedule-hydration-reminders';
import { BEDTIME_CUTOFF_OPTIONS, getDrinkingWindowEndMinute, parseTimeHmToMinutes } from '@/shared/lib/logicalDate';
import { useFormat } from '@/shared/lib/useFormat';
import { font, radius } from '@/shared/theme/scale';
import { useTheme } from '@/shared/theme/ThemeContext';
import { ContainerVectorIcon } from '@/shared/ui/primitives';
import { Button, Card, Group, GroupBlock, Header, Row, Screen, Section, Segmented, Stepper, Tile, Toggle, Txt, useIsland } from '@/shared/ui/kit';
import { CustomTimesEditor } from './CustomTimesEditor';
import { Block, DaysPicker, RadioRows, hm } from './settingsKit';

const INTERVALS = [30, 45, 60, 90, 120];

/** Hydration settings: reminders (status + schedule), how to remind, when to silence, logging. */
export function HydrationSettingsPage() {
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
    containers,
    todayHydration: h,
    saveSettings,
  } = useHydroTempoStore(
    useShallow((s) => ({
      settings: s.settings,
      nextReminderAt: s.nextReminderAt,
      profile: s.profile,
      containers: s.containers,
      todayHydration: s.todayHydration,
      saveSettings: s.saveSettings,
    })),
  );
  const [msg, setMsg] = useState(settings.reminderCustomMessage ?? '');
  const off = !settings.remindersEnabled;

  const agenda = useMemo(() => {
    if (off) return [] as Date[];
    const end = new Date();
    end.setHours(23, 59, 59, 0);
    const computed = computeHydrationReminderTimestamps({
      now: new Date(),
      profile,
      settings,
      todayRemainingMl: h.remainingMl,
      todayGoalMet: h.goalMet,
      defaultCupMl: containers[0]?.capacityMl ?? 250,
    }).filter((d) => d.getTime() <= end.getTime());
    // The first item is the reminder actually scheduled, so this list matches Hoje.
    if (!nextReminderAt || nextReminderAt.getTime() > end.getTime()) return computed;
    return [nextReminderAt, ...computed.filter((d) => d.getTime() > nextReminderAt.getTime() + 10 * 60_000)];
  }, [off, profile, settings, h.remainingMl, h.goalMet, containers, nextReminderAt]);

  const cutoffOn = settings.bedtimeCutoffMin > 0;
  // Last minute water is suggested: the cutoff when on, bedtime otherwise.
  const drinkEndMin = cutoffOn
    ? getDrinkingWindowEndMinute(profile.wakeTimeMin, profile.sleepTimeMin, settings.bedtimeCutoffMin)
    : profile.sleepTimeMin;

  const quiet = settings.quietHours[0] ?? null;
  const setQuiet = (startMin: number, endMin: number) =>
    void saveSettings({
      quietHours: [{ startHm: hm(startMin), endHm: hm(endMin) }],
    });

  return (
    <Screen testID="settings-hydration-screen">
      <Header title={t('ui.settings.pages.hydration')} back />
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Tile icon={off ? BellOff : Bell} bg={off ? c.sunken : c.waterSoft} fg={off ? c.text3 : c.water} size={44} iconSize={22} r={12} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt variant="headline" num>
              {off ? t('ui.settings.remindersOffTitle') : agenda[0] ? t('ui.reminders.nextAt', { time: f.time(agenda[0]) }) : t('ui.reminders.none')}
            </Txt>
            <Txt variant="footnote" tone="secondary">
              {off
                ? t('ui.settings.remindersOffSub')
                : t('ui.settings.untilSleep', {
                    strategy: t(`ui.reminders.strategy.${settings.reminderStrategy}`),
                    time: hm(drinkEndMin),
                  })}
            </Txt>
          </View>
          <Toggle
            value={!off}
            label={t('ui.reminders.toggleA11y')}
            onChange={(v) =>
              void saveSettings({
                remindersEnabled: v,
                remindersPausedUntil: null,
              })
            }
          />
        </View>
        {!off && agenda.length ? (
          <View
            style={{
              flexDirection: 'row',
              gap: 6,
              marginTop: 12,
              overflow: 'hidden',
            }}
          >
            {agenda.slice(0, 5).map((d, i) => (
              <View
                key={d.getTime()}
                style={{
                  paddingVertical: 5,
                  paddingHorizontal: 9,
                  borderRadius: radius.s,
                  backgroundColor: i === 0 ? c.waterSoft : c.sunken,
                }}
              >
                <Txt variant="footnoteStrong" num style={{ color: i === 0 ? c.water : c.text2 }}>
                  {f.time(d)}
                </Txt>
              </View>
            ))}
          </View>
        ) : null}
      </Card>

      {!off ? (
        <>
          <Section title={t('ui.settings.howToRemind')}>
            <Group>
              <RadioRows
                options={(['ADAPTIVE', 'FIXED_INTERVAL', 'CUSTOM_TIMES'] as ReminderStrategy[]).map((s) => ({
                  value: s,
                  label: t(`ui.reminders.strategy.${s}`),
                  sub: t(`ui.settings.strategySub.${s}`),
                }))}
                value={settings.reminderStrategy}
                onChange={(s) => void saveSettings({ reminderStrategy: s })}
              />
              {settings.reminderStrategy === 'CUSTOM_TIMES' ? (
                <CustomTimesEditor
                  times={settings.reminderCustomTimes}
                  onChange={(next) => void saveSettings({ reminderCustomTimes: next })}
                  wakeMin={profile.wakeTimeMin}
                  sleepMin={drinkEndMin}
                />
              ) : (
                <Block
                  title={settings.reminderStrategy === 'ADAPTIVE' ? t('ui.settings.baseInterval') : t('ui.settings.interval')}
                  sub={t('ui.settings.inMinutes')}
                >
                  <Segmented
                    options={INTERVALS.map((v) => ({
                      value: v,
                      label: String(v),
                    }))}
                    value={INTERVALS.includes(settings.reminderIntervalMin) ? settings.reminderIntervalMin : -1}
                    onChange={(v) => void saveSettings({ reminderIntervalMin: v })}
                    unit={t('ui.reminders.minutes')}
                  />
                </Block>
              )}
            </Group>
          </Section>

          <Section title={t('ui.settings.whenSilence')}>
            <Group>
              <Row
                title={t('ui.settings.onGoal')}
                sub={t('ui.settings.onGoalSub')}
                right={<Toggle value={settings.stopWhenGoalMet} label={t('ui.settings.onGoal')} onChange={(v) => void saveSettings({ stopWhenGoalMet: v })} />}
              />
              <Block
                title={t('ui.settings.beforeBed')}
                sub={
                  cutoffOn
                    ? t('ui.settings.beforeBedOn', { time: hm(drinkEndMin), sleep: hm(profile.sleepTimeMin) })
                    : t('ui.settings.beforeBedOff')
                }
              >
                <Segmented
                  options={BEDTIME_CUTOFF_OPTIONS.map((v) => ({
                    value: v,
                    label: v === 0 ? t('ui.settings.beforeBedNone') : t('ui.settings.beforeBedHours', { count: v / 60 }),
                  }))}
                  value={(BEDTIME_CUTOFF_OPTIONS as readonly number[]).includes(settings.bedtimeCutoffMin) ? settings.bedtimeCutoffMin : -1}
                  onChange={(v) => void saveSettings({ bedtimeCutoffMin: v })}
                  testIDPrefix="bedtime-cutoff"
                />
              </Block>
              <Row
                title={t('ui.settings.duringWorkouts')}
                sub={t('ui.settings.duringWorkoutsSub')}
                right={
                  <Toggle
                    value={settings.workoutHydrationMode === 'SUPPRESS_WORK'}
                    label={t('ui.settings.duringWorkouts')}
                    onChange={(v) =>
                      void saveSettings({
                        workoutHydrationMode: v ? 'SUPPRESS_WORK' : 'ALLOW_ALL',
                      })
                    }
                  />
                }
              />
              <Row
                title={t('ui.settings.quietHours')}
                sub={quiet ? `${quiet.startHm} – ${quiet.endHm}` : t('ui.settings.quietHoursSub')}
                right={
                  <Toggle
                    value={!!quiet}
                    label={t('ui.settings.quietHours')}
                    onChange={(v) =>
                      void saveSettings({
                        quietHours: v ? [{ startHm: '13:00', endHm: '14:00' }] : [],
                      })
                    }
                  />
                }
              />
              {quiet ? (
                <GroupBlock style={{ gap: 8 }}>
                  {(['start', 'end'] as const).map((k) => {
                    const s = parseTimeHmToMinutes(quiet.startHm);
                    const e = parseTimeHmToMinutes(quiet.endHm);
                    return (
                      <View
                        key={k}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                        }}
                      >
                        <Txt variant="body">{k === 'start' ? t('ui.settings.from') : t('ui.settings.to')}</Txt>
                        <Stepper
                          value={k === 'start' ? s : e}
                          step={15}
                          min={0}
                          max={1425}
                          format={hm}
                          label={k === 'start' ? t('ui.settings.from') : t('ui.settings.to')}
                          entry={{ kind: 'clock' }}
                          onChange={(v) => (k === 'start' ? setQuiet(v, e) : setQuiet(s, v))}
                        />
                      </View>
                    );
                  })}
                </GroupBlock>
              ) : null}
              <Block title={t('ui.settings.activeDays')}>
                <DaysPicker
                  mask={settings.reminderActiveDaysMask}
                  firstDay={settings.firstDayOfWeek}
                  locale={f.locale}
                  label={t('ui.settings.activeDays')}
                  onToggle={(d) =>
                    void saveSettings({
                      reminderActiveDaysMask: settings.reminderActiveDaysMask ^ (1 << d),
                    })
                  }
                />
              </Block>
              <Block title={t('ui.settings.message')}>
                <TextInput
                  value={msg}
                  onChangeText={setMsg}
                  onEndEditing={() =>
                    void saveSettings({
                      reminderCustomMessage: msg.trim() || null,
                    })
                  }
                  placeholder={t('ui.settings.messagePlaceholder')}
                  placeholderTextColor={c.text3}
                  accessibilityLabel={t('ui.settings.message')}
                  maxLength={80}
                  style={{
                    height: 44,
                    borderRadius: radius.m,
                    backgroundColor: c.sunken,
                    color: c.text,
                    paddingHorizontal: 12,
                    fontSize: font.callout,
                  }}
                />
              </Block>
            </Group>
          </Section>
        </>
      ) : null}

      <Section title={t('ui.settings.logging')}>
        <Group>
          <Row
            tile={{ icon: CupSoda, bg: c.waterSoft, fg: c.water }}
            title={t('ui.settings.containers')}
            sub={t('ui.settings.containersSub', { count: containers.length })}
            right={
              <View style={{ flexDirection: 'row', gap: 2 }}>
                {containers.slice(0, 4).map((ct) => (
                  <ContainerVectorIcon key={ct.id} iconKey={ct.iconKey} color={c.water} size={15} />
                ))}
              </View>
            }
            chevron
            onPress={() => router.push('/hydration/containers')}
          />
          <Row
            tile={{ icon: Coffee, bg: c.waterSoft, fg: c.water }}
            title={t('ui.settings.beverages')}
            sub={settings.beverageTypesEnabled ? t('ui.settings.beveragesOn') : t('ui.settings.beveragesOff')}
            right={
              <Toggle
                value={settings.beverageTypesEnabled}
                label={t('ui.settings.beverages')}
                onChange={(v) => void saveSettings({ beverageTypesEnabled: v })}
              />
            }
          />
          <Block title={t('ui.settings.sweat')} sub={t('ui.settings.sweatSub')}>
            <View style={{ alignItems: 'flex-end' }}>
              <Stepper
                value={settings.sweatRateMlPerHour}
                step={100}
                min={300}
                max={2000}
                onChange={(v) => void saveSettings({ sweatRateMlPerHour: v })}
                format={(v) => `${v} ml/h`}
                label={t('ui.settings.sweat')}
                entry={{ kind: 'integer', suffix: 'ml/h' }}
              />
            </View>
          </Block>
        </Group>
      </Section>
      <View style={{ marginTop: 14 }}>
        <Button
          label={t('ui.settings.testNotification')}
          kind="plain"
          icon={Bell}
          block
          onPress={async () => {
            const ok = await sendTestHydrationNotification(containers, settings.volumeUnit, f.locale);
            island.show(ok ? { title: t('ui.settings.testSent'), tone: 'success' } : { title: t('ui.today.blocked'), tone: 'danger' });
          }}
        />
      </View>
    </Screen>
  );
}
