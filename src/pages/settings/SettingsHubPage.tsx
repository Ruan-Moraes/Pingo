import * as Linking from 'expo-linking';
import { useRouter, type Href } from 'expo-router';
import {
  Bell,
  Brain,
  Check,
  ChevronRight,
  CupSoda,
  Database,
  Droplet,
  Globe,
  Lock,
  Palette,
  Search,
  Smartphone,
  Sun,
  Target,
  Timer,
  User,
  Volume2,
  type LucideIcon,
} from '@/shared/ui/icons';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, TextInput, View } from 'react-native';
import { useHydroTempoStore } from '@/app/store/useHydroTempoStore';
import { useShallow } from 'zustand/react/shallow';
import { PALETTE_PRESETS, type ThemeMode } from '@/shared/theme/tokens';
import { gramsToDisplayWeight } from '@/shared/lib/units';
import { useFormat } from '@/shared/lib/useFormat';
import { font, radius } from '@/shared/theme/scale';
import { isRemindersPaused } from '@/shared/lib/reminders';
import { useTheme } from '@/shared/theme/ThemeContext';
import { EmptyState, Group, GroupBlock, Header, Row, Screen, Section, Segmented, Txt, useIsland, type TileSpec } from '@/shared/ui/kit';
import { useFocusStore } from '@/app/store/useFocusStore';
import { hm } from './settingsKit';

const PRIVACY_POLICY_URL = 'https://hydrotempo-privacidade.ruanmoraessantosbarb.chatgpt.site';

type PageKey = 'profile' | 'goals' | 'hydration' | 'timer' | 'appearance' | 'language' | 'data' | 'containers' | 'focus';
const ROUTE: Record<PageKey, Href> = {
  profile: '/settings/profile',
  goals: '/settings/goals',
  hydration: '/settings/hydration',
  timer: '/settings/audio-notifications',
  appearance: '/settings/appearance',
  language: '/settings/language-units',
  data: '/settings/data',
  containers: '/hydration/containers',
  focus: '/settings/focus',
};
/** Search index (labels are i18n keys under ui.settings.index). */
const INDEX: [string, PageKey][] = [
  ['reminders', 'hydration'],
  ['interval', 'hydration'],
  ['quiet', 'hydration'],
  ['containers', 'containers'],
  ['beverages', 'hydration'],
  ['sweat', 'hydration'],
  ['waterGoal', 'goals'],
  ['acsm', 'goals'],
  ['restDays', 'goals'],
  ['workoutGoal', 'goals'],
  ['voice', 'timer'],
  ['speechRate', 'timer'],
  ['soundPack', 'timer'],
  ['music', 'timer'],
  ['vibration', 'timer'],
  ['keepAwake', 'timer'],
  ['countdown', 'timer'],
  ['prepDefault', 'timer'],
  ['theme', 'appearance'],
  ['accent', 'appearance'],
  ['phaseColors', 'appearance'],
  ['language', 'language'],
  ['volumeUnit', 'language'],
  ['firstDay', 'language'],
  ['backup', 'data'],
  ['csv', 'data'],
  ['erase', 'data'],
  ['weight', 'profile'],
  ['sleep', 'profile'],
  ['rollover', 'profile'],
  ['focusDurations', 'focus'],
  ['focusGoal', 'focus'],
  ['focusStrict', 'focus'],
];

export function SettingsHubPage() {
  const { t } = useTranslation();
  const router = useRouter();
  const island = useIsland();
  const { tokens, scheme } = useTheme();
  const c = tokens.c;
  const f = useFormat();
  const {
    profile,
    settings,
    containers,
    todayHydration,
    workoutGoalProgress: wg,
    saveSettings,
  } = useHydroTempoStore(
    useShallow((s) => ({
      profile: s.profile,
      settings: s.settings,
      containers: s.containers,
      todayHydration: s.todayHydration,
      workoutGoalProgress: s.workoutGoalProgress,
      saveSettings: s.saveSettings,
    })),
  );
  const [q, setQ] = useState('');
  const focusSettings = useFocusStore((s) => s.settings);
  const focusGoal = useFocusStore((s) => s.dailyGoal);

  const tile = (icon: LucideIcon, kind: 'water' | 'work' | 'acc' | 'neu'): TileSpec => {
    const m = {
      water: [c.waterSoft, c.water],
      work: [c.workoutSoft, c.workout],
      acc: [c.accentSoft, c.accent],
      neu: [c.sunken, c.text2],
    }[kind];
    return { icon, bg: m[0]!, fg: m[1]! };
  };
  const go = (k: PageKey) => router.push(ROUTE[k]);
  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    return INDEX.map(([k, p]) => ({
      label: t(`ui.settings.index.${k}`),
      page: p,
    })).filter((r) => r.label.toLowerCase().includes(s));
  }, [q, t]);

  const paused = isRemindersPaused(settings.remindersPausedUntil);
  const quick: {
    key: string;
    icon: LucideIcon;
    label: string;
    on: boolean;
    sub: string;
    toggle: () => void;
  }[] = [
    {
      key: 'rem',
      icon: Bell,
      label: t('ui.settings.reminders'),
      on: settings.remindersEnabled,
      sub: !settings.remindersEnabled
        ? t('ui.reminders.off')
        : paused
          ? t('ui.today.pausedUntilTomorrow')
          : t('ui.settings.everyMin', { min: settings.reminderIntervalMin }),
      toggle: () =>
        void saveSettings({
          remindersEnabled: !settings.remindersEnabled,
          remindersPausedUntil: null,
        }),
    },
    {
      key: 'voice',
      icon: Volume2,
      label: t('ui.settings.voice'),
      on: settings.ttsEnabled,
      sub: settings.ttsEnabled ? t('ui.settings.voiceOn') : t('ui.settings.voiceOff'),
      toggle: () => void saveSettings({ ttsEnabled: !settings.ttsEnabled }),
    },
    {
      key: 'vib',
      icon: Smartphone,
      label: t('ui.settings.vibration'),
      on: settings.vibrationEnabled,
      sub: settings.vibrationEnabled ? t('ui.settings.vibrationOn') : t('ui.reminders.off'),
      toggle: () => void saveSettings({ vibrationEnabled: !settings.vibrationEnabled }),
    },
    {
      key: 'awake',
      icon: Sun,
      label: t('ui.settings.keepAwake'),
      on: settings.keepAwakeEnabled,
      sub: settings.keepAwakeEnabled ? t('ui.settings.keepAwakeOn') : t('ui.settings.keepAwakeOff'),
      toggle: () => void saveSettings({ keepAwakeEnabled: !settings.keepAwakeEnabled }),
    },
  ];

  const preset = PALETTE_PRESETS.find((p) => p.id === settings.paletteId) ?? PALETTE_PRESETS[0]!;
  const goalUnitLabel = wg.goal.goalType.endsWith('SESSIONS') ? '' : ' min';
  const goalPer = wg.goal.goalType.startsWith('WEEKLY') ? t('ui.settings.perWeek') : t('ui.settings.perDay');
  const initial = (profile.displayName ?? '').trim().charAt(0).toUpperCase() || '·';
  const weight = profile.weightGrams
    ? `${gramsToDisplayWeight(profile.weightGrams, settings.weightUnit, profile.weightOriginalVal, profile.weightOriginalUnit).toLocaleString(f.locale)} ${settings.weightUnit}`
    : null;

  return (
    <Screen testID="settings-hub-screen">
      <Header large title={t('tabs.settings')} />
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          backgroundColor: c.sunken,
          borderRadius: radius.m,
          paddingHorizontal: 12,
          height: 40,
        }}
      >
        <Search size={18} color={c.text3} strokeWidth={2} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder={t('ui.settings.search')}
          placeholderTextColor={c.text3}
          accessibilityLabel={t('ui.settings.search')}
          style={{ flex: 1, color: c.text, fontSize: font.body }}
          returnKeyType="search"
          clearButtonMode="while-editing"
        />
      </View>

      {q.trim() ? (
        <Section title={t('ui.settings.results', { count: results.length })}>
          {results.length ? (
            <Group>
              {results.map((r) => (
                <Row key={r.label} title={r.label} sub={t(`ui.settings.pages.${r.page}`)} chevron onPress={() => go(r.page)} />
              ))}
            </Group>
          ) : (
            <EmptyState title={t('ui.settings.noResults')} body={t('ui.settings.noResultsBody')} />
          )}
        </Section>
      ) : (
        <>
          <Pressable
            onPress={() => go('profile')}
            accessibilityRole="button"
            accessibilityLabel={t('ui.settings.pages.profile')}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 14,
              backgroundColor: pressed ? c.sunken : c.surface,
              borderRadius: radius.l,
              padding: 14,
              marginTop: 16,
            })}
          >
            <View
              style={{
                width: 52,
                height: 52,
                borderRadius: 26,
                backgroundColor: c.accentSoft,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {initial === '·' ? (
                <User size={24} color={c.accent} strokeWidth={2} />
              ) : (
                <Txt style={{ fontSize: 20, fontWeight: '700', color: c.accent }}>{initial}</Txt>
              )}
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt variant="headline">{profile.displayName || t('ui.settings.yourProfile')}</Txt>
              <Txt variant="footnote" tone="secondary">
                {[weight, t(`ui.settings.activity.${profile.activityLevel}`).toLowerCase()].filter(Boolean).join(' · ')}
              </Txt>
              <Txt variant="footnote" tone="tertiary" num>
                {t('ui.settings.dayRange', {
                  wake: hm(profile.wakeTimeMin),
                  sleep: hm(profile.sleepTimeMin),
                })}
              </Txt>
            </View>
            <ChevronRight size={18} color={c.text3} strokeWidth={2} />
          </Pressable>

          <Section title={t('ui.settings.shortcuts')}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {quick.map((qt) => (
                <Pressable
                  key={qt.key}
                  onPress={qt.toggle}
                  accessibilityRole="switch"
                  accessibilityState={{ checked: qt.on }}
                  accessibilityLabel={`${qt.label}, ${qt.sub}`}
                  style={({ pressed }) => ({
                    width: '48.8%',
                    minHeight: 86,
                    borderRadius: radius.l,
                    backgroundColor: pressed ? c.sunken : c.surface,
                    paddingVertical: 12,
                    paddingHorizontal: 14,
                    gap: 10,
                  })}
                >
                  <View
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 10,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: qt.on ? c.accent : c.sunken,
                    }}
                  >
                    <qt.icon size={18} color={qt.on ? c.onAccent : c.text2} strokeWidth={2} />
                  </View>
                  <View>
                    <Txt variant="calloutStrong">{qt.label}</Txt>
                    <Txt variant="footnote" tone="secondary">
                      {qt.sub}
                    </Txt>
                  </View>
                </Pressable>
              ))}
            </View>
          </Section>

          <Section title={t('ui.settings.goals')}>
            <Group>
              <Row
                tile={tile(Droplet, 'water')}
                title={t('ui.history.water')}
                sub={t('ui.settings.goalWaterSub')}
                value={`${f.vol(todayHydration.baseGoalMl)}/${t('ui.settings.day')}`}
                chevron
                onPress={() => go('goals')}
              />
              <Row
                tile={tile(Target, 'work')}
                title={t('ui.history.workout')}
                sub={t(`settings.goals.workoutGoalTypes.${wg.goal.goalType}`)}
                value={`${wg.targetValue}${goalUnitLabel}/${goalPer}`}
                chevron
                onPress={() => go('goals')}
              />
            </Group>
          </Section>

          <Section title={t('ui.settings.pages.hydration')}>
            <Group>
              <Row
                tile={tile(Bell, 'water')}
                title={t('ui.settings.reminders')}
                value={settings.remindersEnabled ? t(`ui.reminders.strategy.${settings.reminderStrategy}`) : t('ui.reminders.off')}
                chevron
                onPress={() => go('hydration')}
              />
              <Row
                tile={tile(CupSoda, 'water')}
                title={t('ui.settings.containersAndDrinks')}
                value={String(containers.length)}
                chevron
                onPress={() => go('containers')}
              />
            </Group>
          </Section>

          <Section title={t('ui.settings.pages.timer')}>
            <Group>
              <Row
                tile={tile(Volume2, 'work')}
                title={t('ui.settings.soundVoice')}
                value={t(`ui.settings.packs.${settings.soundPackId}`)}
                chevron
                onPress={() => go('timer')}
              />
              <Row
                tile={tile(Timer, 'work')}
                title={t('ui.settings.timerDefaults')}
                sub={t('ui.settings.timerDefaultsSub', {
                  s: settings.countdownSeconds,
                  end: t(`ui.settings.blockEnd.${settings.blockEndBehavior}`).toLowerCase(),
                })}
                chevron
                onPress={() => go('timer')}
              />
            </Group>
          </Section>

          <Section title={t('ui.focus.title')}>
            <Group>
              <Row
                tile={{ icon: Brain, bg: c.focusSoft, fg: c.focus }}
                title={t('ui.settings.pages.focus')}
                sub={t('ui.focus.settings.goalValue', { count: focusGoal })}
                value={`${focusSettings.workMin}/${focusSettings.shortBreakMin} min`}
                chevron
                onPress={() => go('focus')}
                testID="settings-focus-row"
              />
            </Group>
          </Section>

          <Section title={t('ui.settings.pages.appearance')}>
            <Group>
              <GroupBlock style={{ paddingBottom: 10 }}>
                <Segmented
                  options={(['SYSTEM', 'LIGHT', 'DARK'] as ThemeMode[]).map((m) => ({ value: m, label: t(`ui.settings.theme.${m}`) }))}
                  value={settings.themeMode}
                  onChange={(m) => void saveSettings({ themeMode: m })}
                />
              </GroupBlock>
              <View
                style={{
                  paddingTop: 4,
                  paddingHorizontal: 14,
                  paddingBottom: 14,
                }}
              >
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'baseline',
                    marginBottom: 10,
                  }}
                >
                  <Txt variant="callout" tone="secondary">
                    {t('ui.settings.accent')}
                  </Txt>
                  <Txt variant="footnote" tone="tertiary">
                    {settings.customPrimaryHex ? t('ui.settings.custom') : t(preset.nameKey)}
                  </Txt>
                </View>
                <View style={{ flexDirection: 'row', gap: 12 }}>
                  {PALETTE_PRESETS.map((p) => {
                    const col = scheme === 'dark' ? p.dark.primary : p.light.primary;
                    const on = settings.paletteId === p.id && !settings.customPrimaryHex;
                    return (
                      <Pressable
                        key={p.id}
                        onPress={() =>
                          void saveSettings({
                            paletteId: p.id,
                            customPrimaryHex: null,
                          })
                        }
                        accessibilityRole="radio"
                        accessibilityState={{ checked: on }}
                        accessibilityLabel={t(p.nameKey)}
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: 17,
                          backgroundColor: col,
                          alignItems: 'center',
                          justifyContent: 'center',
                          borderWidth: on ? 2 : 0,
                          borderColor: c.surface,
                          outlineColor: c.text,
                          outlineWidth: on ? 2 : 0,
                          outlineStyle: 'solid',
                        }}
                      >
                        {on ? <Check size={16} color={c.onAccent} strokeWidth={2.4} /> : null}
                      </Pressable>
                    );
                  })}
                </View>
              </View>
              <Row tile={tile(Palette, 'acc')} title={t('ui.settings.phaseColorsMore')} chevron onPress={() => go('appearance')} />
            </Group>
          </Section>

          <Section title={t('ui.settings.general')}>
            <Group>
              <Row
                tile={tile(Globe, 'neu')}
                title={t('ui.settings.pages.language')}
                value={`${f.locale.slice(0, 2).toUpperCase()} · ${settings.volumeUnit === 'fl_oz' ? 'fl oz' : settings.volumeUnit} · ${settings.weightUnit}`}
                chevron
                onPress={() => go('language')}
              />
              <Row
                tile={tile(Database, 'neu')}
                title={t('ui.settings.pages.data')}
                sub={t('ui.settings.lastBackup')}
                value={settings.lastBackupAt ? f.shortDate(new Date(settings.lastBackupAt)) : t('ui.settings.never')}
                chevron
                onPress={() => go('data')}
              />
              <Row
                tile={tile(Lock, 'neu')}
                title={t('ui.settings.privacyPolicy')}
                chevron
                onPress={() => {
                  void Linking.openURL(PRIVACY_POLICY_URL).catch(() => {
                    island.show({ title: t('ui.settings.privacyPolicyUnavailable') });
                  });
                }}
              />
            </Group>
          </Section>
        </>
      )}
      <Txt variant="footnote" tone="tertiary" oneLine={false} style={{ textAlign: 'center', marginTop: 26, lineHeight: 20 }}>
        {t('ui.settings.footer')}
      </Txt>
    </Screen>
  );
}
