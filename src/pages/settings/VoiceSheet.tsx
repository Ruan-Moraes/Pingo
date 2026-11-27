import { Play } from '@/shared/ui/icons';
import type { TFunction } from 'i18next';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useHydroTempoStore } from '@/app/store/useHydroTempoStore';
import { useShallow } from 'zustand/react/shallow';
import { audioEngine, type OfflineVoiceInfo } from '@/shared/audio/audioEngine';
import { useTheme } from '@/shared/theme/ThemeContext';
import { Group, Sheet, Txt } from '@/shared/ui/kit';
import { RadioRows } from './settingsKit';

const MAX = 8;

export function voiceQualityKey(v: OfflineVoiceInfo): 'premium' | 'enhanced' | 'default' {
  const id = v.identifier.toLowerCase();
  if (id.includes('premium')) return 'premium';
  if (v.quality === 'Enhanced' || id.includes('enhanced')) return 'enhanced';
  return 'default';
}

/** Android voice names are technical ids ("pt-br-x-afs-local"), so they get a numbered label. */
export function voiceLabel(v: OfflineVoiceInfo, i: number, t: TFunction) {
  return Platform.OS === 'android' || v.name === v.identifier ? t('ui.settings.voiceN', { n: i + 1 }) : v.name;
}

export function VoiceSheet({ visible, onClose, voices, locale }: { visible: boolean; onClose: () => void; voices: OfflineVoiceInfo[]; locale: string }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const c = tokens.c;
  const { settings, saveSettings } = useHydroTempoStore(useShallow((s) => ({ settings: s.settings, saveSettings: s.saveSettings })));
  const list = voices.slice(0, MAX);
  const value = settings.ttsVoiceIdentifier && list.some((v) => v.identifier === settings.ttsVoiceIdentifier) ? settings.ttsVoiceIdentifier : '';

  const sample = (id: string | null) =>
    void audioEngine.speakInstruction(t('ui.settings.voiceSample'), {
      language: settings.ttsLanguageOverride ?? locale,
      voiceIdentifier: id,
      rate: settings.ttsSpeechRate,
      volume: settings.alertVolume,
      musicMode: settings.musicCoexistenceMode,
    });

  const options = [
    {
      value: '',
      label: t('ui.settings.voiceAuto'),
      sub: t('ui.settings.voiceAutoSub'),
    },
    ...list.map((v, i) => ({
      value: v.identifier,
      label: voiceLabel(v, i, t),
      sub: `${v.language} · ${t(`ui.settings.voiceQuality.${voiceQualityKey(v)}`)}`,
    })),
  ];

  return (
    <Sheet visible={visible} onClose={onClose} title={t('ui.settings.voiceChoice')} description={t('ui.settings.voiceTip')} testID="voice-sheet">
      <Group>
        {options.map((o, i) => (
          <View
            key={o.value || 'auto'}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              borderTopWidth: i ? StyleSheet.hairlineWidth * 2 : 0,
              borderTopColor: c.line,
            }}
          >
            <View style={{ flex: 1 }}>
              <RadioRows
                options={[o]}
                value={value}
                onChange={(id) => {
                  void saveSettings({ ttsVoiceIdentifier: id || null });
                  sample(id || null);
                }}
              />
            </View>
            <Pressable
              onPress={() => sample(o.value || null)}
              accessibilityRole="button"
              accessibilityLabel={t('ui.settings.listen', { name: o.label })}
              style={{
                width: 44,
                height: 44,
                alignItems: 'center',
                justifyContent: 'center',
                marginRight: 4,
              }}
            >
              <Play size={16} color={c.accent} fill={c.accent} strokeWidth={2} />
            </Pressable>
          </View>
        ))}
      </Group>
      {!list.length ? (
        <Txt variant="footnote" tone="secondary" oneLine={false} style={{ marginTop: 10 }}>
          {t('ui.settings.noneAvailable')}
        </Txt>
      ) : null}
    </Sheet>
  );
}
