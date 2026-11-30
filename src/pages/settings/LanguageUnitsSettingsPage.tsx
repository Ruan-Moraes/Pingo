import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useHydroTempoStore } from '@/app/store/useHydroTempoStore';
import { useShallow } from 'zustand/react/shallow';
import type { LocaleMode } from '@/shared/i18n';
import { formatVolumeSmart } from '@/shared/lib/useFormat';
import { type VolumeUnit, type WeightUnit } from '@/shared/lib/units';
import { radius } from '@/shared/theme/scale';
import { useTheme } from '@/shared/theme/ThemeContext';
import { Check, Smartphone } from '@/shared/ui/icons';
import { Group, GroupBlock, Header, Screen, Section, Segmented, Txt } from '@/shared/ui/kit';
import { Block } from './settingsKit';
import { formatDate } from '@/shared/lib/dateFormat';

const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);
const LOCALES: LocaleMode[] = ['SYSTEM', 'pt-BR', 'en-US', 'es-ES'];
/** The app's locales are country variants (pt-BR, en-US, es-ES), so the flag names the variant. */
const FLAGS: Record<Exclude<LocaleMode, 'SYSTEM'>, string> = { 'pt-BR': '🇧🇷', 'en-US': '🇺🇸', 'es-ES': '🇪🇸' };

/**
 * One language option: a badge (flag, or the phone for "Automatic"), the language in its own name and its
 * variant, and a check. The selected option is tinted so the current choice reads at a glance.
 */
function LanguageOption({
  mode,
  selected,
  sub,
  onPress,
  _index,
}: {
  mode: LocaleMode;
  selected: boolean;
  sub: string;
  onPress: () => void;
  _index?: number;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const c = tokens.c;
  const title = t(`ui.settings.locales.${mode}`);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={`${title}, ${sub}`}
      testID={`language-${mode}`}
      style={({ pressed }) => [
        { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, paddingHorizontal: 14 },
        _index ? { borderTopWidth: StyleSheet.hairlineWidth * 2, borderTopColor: c.line } : null,
        selected ? { backgroundColor: c.accentSoft } : pressed ? { backgroundColor: c.sunken } : null,
      ]}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: selected ? c.surface : c.sunken,
          borderWidth: selected ? 2 : 0,
          borderColor: c.accent,
        }}
      >
        {mode === 'SYSTEM' ? (
          <Smartphone size={19} color={selected ? c.accent : c.text2} strokeWidth={2} />
        ) : (
          <Txt style={{ fontSize: 20, lineHeight: 24 }}>{FLAGS[mode]}</Txt>
        )}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt variant="bodyMedium" style={{ color: selected ? c.accent : c.text, fontWeight: selected ? '700' : '500' }}>
          {title}
        </Txt>
        <Txt variant="footnote" tone="secondary">
          {sub}
        </Txt>
      </View>
      <View
        style={{
          width: 24,
          height: 24,
          borderRadius: radius.pill,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: selected ? c.accent : 'transparent',
          borderWidth: selected ? 0 : 2,
          borderColor: c.line,
        }}
      >
        {selected ? <Check size={15} color={c.onAccent} strokeWidth={3} /> : null}
      </View>
    </Pressable>
  );
}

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
          {LOCALES.map((l) => (
            <LanguageOption
              key={l}
              mode={l}
              selected={settings.localeMode === l}
              // "Automatic" also says which language the phone gives right now.
              sub={
                l === 'SYSTEM'
                  ? t('ui.settings.autoNow', { language: t(`ui.settings.locales.${effectiveLocale}`) })
                  : t(`ui.settings.localesSub.${l}`)
              }
              onPress={() => void saveSettings({ localeMode: l })}
            />
          ))}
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
