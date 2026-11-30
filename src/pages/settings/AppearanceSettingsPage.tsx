import { Check, Droplet, Info, Plus } from '@/shared/ui/icons';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, TextInput, View } from 'react-native';
import { useHydroTempoStore } from '@/app/store/useHydroTempoStore';
import { useShallow } from 'zustand/react/shallow';
import type { AppSettings } from '@/entities/app-settings';
import { font, radius } from '@/shared/theme/scale';
import { useTheme } from '@/shared/theme/ThemeContext';
import {
  buildSemanticTokens,
  DEFAULT_TIMER_PHASE_COLORS,
  getAccessibleOnColor,
  getContrastRatio,
  isValidHexColor,
  PALETTE_PRESETS,
  phaseInk,
  withAlpha,
  type SemanticTokens,
  type ThemeMode,
} from '@/shared/theme/tokens';
import { Button, Card, Group, GroupBlock, Header, Ring, Screen, Section, Toggle, Txt, useIsland } from '@/shared/ui/kit';

const SWATCHES = ['#D97706', '#DC2626', '#059669', '#0284C7', '#7C3AED', '#0D9488', '#334155'];
const SWATCH = 32;
type PhaseKey = 'timerPrepHex' | 'timerWorkHex' | 'timerRestHex' | 'timerTransitionHex' | 'timerDoneHex';
const PHASES: {
  key: PhaseKey;
  tk: keyof SemanticTokens['timer'];
  label: string;
}[] = [
  { key: 'timerPrepHex', tk: 'prep', label: 'PREP' },
  { key: 'timerWorkHex', tk: 'work', label: 'WORK' },
  { key: 'timerRestHex', tk: 'rest', label: 'REST' },
  { key: 'timerTransitionHex', tk: 'transition', label: 'TRANSITION' },
  { key: 'timerDoneHex', tk: 'done', label: 'DONE' },
];

/** The color the user picked for a phase, or the default one (uppercase hex). */
function chosenPhaseHex(settings: AppSettings, p: (typeof PHASES)[number]): string {
  const v = settings[p.key];
  return (v && isValidHexColor(v) ? v : DEFAULT_TIMER_PHASE_COLORS[p.tk]).toUpperCase();
}

export function AppearanceSettingsPage() {
  const { t } = useTranslation();
  const { tokens, scheme } = useTheme();
  const c = tokens.c;
  const island = useIsland();
  const { settings, saveSettings } = useHydroTempoStore(useShallow((s) => ({ settings: s.settings, saveSettings: s.saveSettings })));
  const [hexOpen, setHexOpen] = useState(!!settings.customPrimaryHex);
  const [hex, setHex] = useState(settings.customPrimaryHex ?? '');
  const ratio = getContrastRatio(c.accent, c.onAccent);
  const preset = PALETTE_PRESETS.find((p) => p.id === settings.paletteId) ?? PALETTE_PRESETS[0]!;
  const prefs = {
    paletteId: settings.paletteId,
    customPrimaryHex: settings.customPrimaryHex,
  };
  const L = buildSemanticTokens('light', prefs).c;
  const D = buildSemanticTokens('dark', prefs).c;

  const mini = (k: typeof L, half?: typeof L) => (
    <View
      style={{
        width: '100%',
        height: 58,
        borderRadius: 9,
        padding: 7,
        gap: 5,
        overflow: 'hidden',
        backgroundColor: k.canvas,
        flexDirection: 'column',
      }}
    >
      {half ? (
        <View
          style={{
            position: 'absolute',
            right: 0,
            top: 0,
            bottom: 0,
            width: '50%',
            backgroundColor: half.canvas,
          }}
        />
      ) : null}
      <View
        style={{
          width: '60%',
          height: 6,
          borderRadius: 3,
          backgroundColor: k.text,
          opacity: 0.85,
        }}
      />
      <View
        style={{
          width: '90%',
          height: 14,
          borderRadius: 4,
          backgroundColor: k.surface,
          borderWidth: 1,
          borderColor: k.line,
        }}
      />
      <View
        style={{
          width: '45%',
          height: 9,
          borderRadius: 3,
          backgroundColor: k.accent,
        }}
      />
    </View>
  );
  const applyHex = () => {
    const v = hex.trim();
    if (!v) return void saveSettings({ customPrimaryHex: null });
    const norm = v.startsWith('#') ? v : `#${v}`;
    if (isValidHexColor(norm)) void saveSettings({ customPrimaryHex: norm.toUpperCase() });
    else
      island.show({
        title: t('ui.settings.hexInvalid'),
        tone: 'neutral',
        icon: Info,
      });
  };

  return (
    <Screen testID="settings-appearance-screen">
      <Header title={t('ui.settings.pages.appearance')} back />
      <Card style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
        <Ring progress={0.62} size={64} stroke={7} color={c.water} track={c.sunken}>
          <Droplet size={20} color={c.water} strokeWidth={2} />
        </Ring>
        <View style={{ flex: 1, minWidth: 0, gap: 8 }}>
          <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }} pointerEvents="none">
            <Button label={t('ui.today.start')} size="sm" />
            <View
              style={{
                borderRadius: 999,
                paddingVertical: 7,
                paddingHorizontal: 13,
                backgroundColor: c.accent,
              }}
            >
              <Txt variant="callout" style={{ color: c.onAccent, fontWeight: '500' }}>
                {t('ui.settings.filter')}
              </Txt>
            </View>
            <Toggle value label={t('ui.settings.example')} onChange={() => undefined} />
          </View>
          <Txt variant="footnote" tone="secondary">
            {t('ui.settings.contrast', {
              ratio: ratio.toFixed(1).replace('.', ','),
              status: ratio >= 4.5 ? t('ui.settings.ok') : t('ui.settings.low'),
            })}
          </Txt>
        </View>
      </Card>

      <Section title={t('ui.settings.themeTitle')}>
        <Group>
          <GroupBlock style={{ flexDirection: 'row', gap: 8 }}>
            {(['SYSTEM', 'LIGHT', 'DARK'] as ThemeMode[]).map((m) => {
              const on = settings.themeMode === m;
              return (
                <Pressable
                  key={m}
                  onPress={() => void saveSettings({ themeMode: m })}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={t(`ui.settings.theme.${m}`)}
                  style={{
                    flex: 1,
                    borderWidth: 2,
                    borderColor: on ? c.accent : 'transparent',
                    borderRadius: 14,
                    backgroundColor: c.sunken,
                    padding: 8,
                    paddingBottom: 10,
                    gap: 8,
                    alignItems: 'center',
                  }}
                >
                  {m === 'SYSTEM' ? mini(L, D) : m === 'LIGHT' ? mini(L) : mini(D)}
                  <Txt variant="footnoteStrong">{t(`ui.settings.theme.${m}`)}</Txt>
                </Pressable>
              );
            })}
          </GroupBlock>
        </Group>
      </Section>

      <Section title={t('ui.settings.accent')} note={t('ui.settings.accentNote')}>
        <Group>
          <GroupBlock>
            <View style={{ flexDirection: 'row', gap: 12, flexWrap: 'wrap' }}>
              {PALETTE_PRESETS.map((p) => {
                const col = scheme === 'dark' ? p.dark.primary : p.light.primary;
                const on = settings.paletteId === p.id && !settings.customPrimaryHex;
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => {
                      setHexOpen(false);
                      setHex('');
                      void saveSettings({
                        paletteId: p.id,
                        customPrimaryHex: null,
                      });
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={t(p.nameKey)}
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 20,
                      backgroundColor: col,
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderWidth: on ? 2 : 0,
                      borderColor: c.surface,
                      outlineWidth: on ? 2 : 0,
                      outlineColor: c.text,
                      outlineStyle: 'solid',
                    }}
                  >
                    {on ? <Check size={18} color={getAccessibleOnColor(col)} strokeWidth={2.4} /> : null}
                  </Pressable>
                );
              })}
              <Pressable
                onPress={() => setHexOpen((v) => !v)}
                accessibilityRole="button"
                accessibilityLabel={t('ui.settings.customColor')}
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderWidth: settings.customPrimaryHex ? 0 : 2,
                  borderStyle: 'dashed',
                  borderColor: c.line,
                  backgroundColor: settings.customPrimaryHex ?? 'transparent',
                }}
              >
                {settings.customPrimaryHex ? (
                  <Check size={18} color={getAccessibleOnColor(settings.customPrimaryHex)} strokeWidth={2.4} />
                ) : (
                  <Plus size={18} color={c.text2} strokeWidth={2} />
                )}
              </Pressable>
            </View>
            {hexOpen ? (
              <View
                style={{
                  flexDirection: 'row',
                  gap: 8,
                  alignItems: 'center',
                  marginTop: 12,
                }}
              >
                <TextInput
                  value={hex}
                  onChangeText={setHex}
                  onEndEditing={applyHex}
                  onSubmitEditing={applyHex}
                  placeholder="#RRGGBB"
                  placeholderTextColor={c.text3}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  maxLength={7}
                  accessibilityLabel={t('ui.settings.customColor')}
                  style={{
                    flex: 1,
                    height: 40,
                    borderRadius: radius.m,
                    borderWidth: 1,
                    borderColor: c.line,
                    backgroundColor: c.canvas,
                    color: c.text,
                    paddingHorizontal: 12,
                    fontSize: font.callout,
                    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
                  }}
                />
                <Button label={t('ui.settings.apply')} size="sm" kind="tonal" onPress={applyHex} />
              </View>
            ) : null}
            <Txt variant="footnote" tone="secondary" style={{ marginTop: 10 }}>
              {settings.customPrimaryHex ? t('ui.settings.customHex', { hex: settings.customPrimaryHex }) : t(preset.nameKey)}
              {c.accentAdjusted ? ` · ${t('ui.settings.adjusted')}` : ''}
            </Txt>
            {c.accentNear ? (
              <View accessibilityRole="text" style={{ flexDirection: 'row', gap: 6, marginTop: 8 }}>
                <Info size={15} color={c.warning} strokeWidth={2} />
                <Txt variant="footnote" oneLine={false} style={{ color: c.warning, flex: 1 }}>
                  {t('ui.settings.nearDomain', {
                    domain: t(c.accentNear === 'water' ? 'ui.history.water' : 'ui.history.workout').toLowerCase(),
                  })}
                </Txt>
              </View>
            ) : null}
          </GroupBlock>
        </Group>
      </Section>

      <Section title={t('ui.settings.phaseColors')} note={t('ui.settings.phaseColorsNote')}>
        <Group>
          {PHASES.map((p) => {
            // Selection compares the color the user chose (or the default), not the displayed one: the timer
            // shifts each color until its text is readable, so the displayed color often differs from the swatch.
            const chosen = chosenPhaseHex(settings, p);
            const phase = tokens.timer[p.tk];
            const name = t(`ui.settings.phaseNames.${p.tk}`);
            return (
              <GroupBlock key={p.key} style={{ gap: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Txt variant="calloutStrong" style={{ flex: 1 }}>
                    {name}
                  </Txt>
                  <View
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                    style={{ backgroundColor: phase.bg, borderRadius: radius.pill, paddingVertical: 5, paddingHorizontal: 12 }}
                  >
                    <Txt variant="footnoteStrong" num style={{ color: phase.fg }}>
                      0:20
                    </Txt>
                  </View>
                </View>
                <View accessibilityRole="radiogroup" accessibilityLabel={name} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  {SWATCHES.map((h) => {
                    const on = chosen === h.toUpperCase();
                    // Shown exactly as the timer will draw it (contrast-adjusted), so what you pick is what you get.
                    const ink = phaseInk(h);
                    return (
                      <Pressable
                        key={h}
                        onPress={() =>
                          void saveSettings({
                            [p.key]: h,
                          } as Partial<AppSettings>)
                        }
                        hitSlop={6}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: on }}
                        accessibilityLabel={`${name}: ${h}`}
                        style={{
                          width: SWATCH,
                          height: SWATCH,
                          borderRadius: SWATCH / 2,
                          backgroundColor: ink.bg,
                          alignItems: 'center',
                          justifyContent: 'center',
                          // A hairline keeps dark swatches (slate) visible on the dark card.
                          borderWidth: on ? 2 : 1,
                          borderColor: on ? c.surface : withAlpha(c.text, 0.12),
                          outlineWidth: on ? 2 : 0,
                          outlineColor: c.text,
                          outlineStyle: 'solid',
                        }}
                      >
                        {on ? <Check size={16} color={ink.fg} strokeWidth={2.6} /> : null}
                      </Pressable>
                    );
                  })}
                </View>
              </GroupBlock>
            );
          })}
        </Group>
      </Section>
      <View style={{ marginTop: 10 }}>
        <Button
          label={t('ui.settings.resetPhaseColors')}
          kind="plain"
          block
          disabled={PHASES.every((p) => chosenPhaseHex(settings, p) === DEFAULT_TIMER_PHASE_COLORS[p.tk].toUpperCase())}
          onPress={() =>
            void saveSettings({
              timerPrepHex: null,
              timerWorkHex: null,
              timerRestHex: null,
              timerTransitionHex: null,
              timerDoneHex: null,
            })
          }
        />
      </View>
    </Screen>
  );
}
