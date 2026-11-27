import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useHydroTempoStore } from '@/app/store/useHydroTempoStore';
import { useShallow } from 'zustand/react/shallow';
import type { LocaleMode } from '@/shared/i18n';
import { formatVolumeSmart } from '@/shared/lib/useFormat';
import { type VolumeUnit, type WeightUnit } from '@/shared/lib/units';
import { useTheme } from '@/shared/theme/ThemeContext';
import { Group, GroupBlock, Header, Screen, Section, Segmented, Txt } from '@/shared/ui/kit';
import { Block, RadioRows } from './settingsKit';
import { formatDate } from '@/shared/lib/dateFormat';

const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);
const LOCALES: LocaleMode[] = ['SYSTEM', 'pt-BR', 'en-US', 'es-ES'];

export function LanguageUnitsSettingsPage() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const c = tokens.c;
  const { settings, todayHydration, effectiveLocale, saveSettings } = useHydroTempoStore(
    useShallow((s) => ({
      settings: s.settings,
      todayHydration: s.todayHydration,
      effectiveLocale: s.effectiveLocale,
      saveSettings: s.saveSettings,
    })),
  );
  const volEx = `${formatVolumeSmart(250, settings.volumeUnit, effectiveLocale)} · ${formatVolumeSmart(todayHydration.baseGoalMl, settings.volumeUnit, effectiveLocale)}`;
  const order = Array.from({ length: 7 }, (_, i) => (i + settings.firstDayOfWeek) % 7);

  return (
    <Screen testID="settings-language-screen">
      <Header title={t('ui.settings.pages.language')} back />
      <Section title={t('ui.settings.languageTitle')} note={t('ui.settings.languageNote')} first>
        <Group>
          <RadioRows
            options={LOCALES.map((l) => ({
              value: l,
              label: t(`ui.settings.locales.${l}`),
              sub: t(`ui.settings.localesSub.${l}`),
            }))}
            value={settings.localeMode}
            onChange={(l) => void saveSettings({ localeMode: l })}
          />
        </Group>
      </Section>
      <Section title={t('ui.settings.units')}>
        <Group>
          <Block title={t('ui.settings.volume')} sub={volEx}>
            <Segmented
              options={(['ml', 'L', 'fl_oz'] as VolumeUnit[]).map((u) => ({
                value: u,
                label: u === 'fl_oz' ? 'fl oz' : u,
              }))}
              value={settings.volumeUnit}
              onChange={(u) => void saveSettings({ volumeUnit: u })}
            />
          </Block>
          <Block title={t('ui.settings.bodyWeight')}>
            <Segmented
              options={(['kg', 'lb'] as WeightUnit[]).map((u) => ({
                value: u,
                label: u,
              }))}
              value={settings.weightUnit}
              onChange={(u) => void saveSettings({ weightUnit: u })}
            />
          </Block>
        </Group>
      </Section>
      <Section title={t('ui.settings.calendar')} note={t('ui.settings.calendarNote')}>
        <Group>
          <Block title={t('ui.settings.weekStarts')}>
            <Segmented
              options={[
                {
                  value: 1 as const,
                  label: cap(formatDate(new Date(2024, 0, 8), effectiveLocale, { weekday: 'long' }).split('-')[0]!),
                },
                {
                  value: 0 as const,
                  label: cap(
                    formatDate(new Date(2024, 0, 7), effectiveLocale, {
                      weekday: 'long',
                    }),
                  ),
                },
              ]}
              value={settings.firstDayOfWeek}
              onChange={(v) => void saveSettings({ firstDayOfWeek: v })}
            />
          </Block>
          <GroupBlock style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            {order.map((d, i) => (
              <View key={d} style={{ width: 34, alignItems: 'center' }}>
                <Txt variant="footnoteStrong" style={{ color: i === 0 ? c.accent : c.text3 }}>
                  {formatDate(new Date(2024, 0, 7 + d), effectiveLocale, { weekday: 'narrow' }).toUpperCase()}
                </Txt>
              </View>
            ))}
          </GroupBlock>
        </Group>
      </Section>
    </Screen>
  );
}
