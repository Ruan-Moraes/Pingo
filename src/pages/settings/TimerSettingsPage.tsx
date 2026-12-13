import * as Linking from 'expo-linking';
import * as Notifications from 'expo-notifications';
import { useFocusEffect } from 'expo-router';
import { Mic, Play, Smartphone, Sun, Volume2 } from '@/shared/ui/icons';
import React, { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, Platform, Pressable, StyleSheet, View } from 'react-native';
import { usePingoStore } from '@/app/store/usePingoStore';
import { useShallow } from 'zustand/react/shallow';
import type { BlockEndBehavior, MusicCoexistenceMode, SoundPackId } from '@/entities/app-settings';
import { getNotificationPermissionStatus, requestNotificationPermission } from '@/features/schedule-hydration-reminders';
import { audioEngine, type OfflineVoiceInfo } from '@/shared/audio/audioEngine';
import { useFormat } from '@/shared/lib/useFormat';
import { useTheme } from '@/shared/theme/ThemeContext';
import { phaseInk } from '@/shared/theme/tokens';
import { Button, Card, Chip, Group, GroupBlock, Header, Pill, Row, Screen, Section, Segmented, Stepper, Toggle, Txt } from '@/shared/ui/kit';
import { Block, RadioRows } from './settingsKit';
import { VoiceSheet, voiceLabel, voiceQualityKey } from './VoiceSheet';

const PACKS: SoundPackId[] = ['whistle', 'bell', 'soft', 'beep', 'mute'];
const MARKS = [30, 10, 5, 3];

/** Workout & timer: preview of how a block starts, defaults, block end, sound pack, music, voice, device, diagnostics. */
export function TimerSettingsPage() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const c = tokens.c;
  const f = useFormat();
  const { settings, saveSettings } = usePingoStore(useShallow((s) => ({ settings: s.settings, saveSettings: s.saveSettings })));
  const [perm, setPerm] = useState<'granted' | 'denied' | 'undetermined'>('granted');
  const [exactAlarm, setExactAlarm] = useState<Awaited<ReturnType<typeof Notifications.getExactAlarmPermissionsAsync>> | null>(null);
  const [exactAlarmBusy, setExactAlarmBusy] = useState(false);
  const [exactAlarmError, setExactAlarmError] = useState(false);
  const exactAlarmRequest = useRef(false);
  const supportsExactAlarmAccess = Platform.OS === 'android' && Number(Platform.Version) >= 31;
  const [voiceList, setVoiceList] = useState<OfflineVoiceInfo[] | null>(null);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const voices = voiceList?.length ?? null;

  useFocusEffect(
    useCallback(() => {
      void getNotificationPermissionStatus().then(setPerm);
      void audioEngine.getOfflineVoices(settings.ttsLanguageOverride ?? f.locale).then(setVoiceList);
    }, [f.locale, settings.ttsLanguageOverride]),
  );

  useFocusEffect(
    useCallback(() => {
      if (!supportsExactAlarmAccess) return;
      let active = true;
      const refresh = () => {
        if (exactAlarmRequest.current) return;
        void Notifications.getExactAlarmPermissionsAsync()
          .then((result) => {
            if (active && !exactAlarmRequest.current) setExactAlarm(result);
          })
          .catch(() => {
            if (active && !exactAlarmRequest.current) setExactAlarm(null);
          });
      };
      refresh();
      const listener = AppState.addEventListener('change', (state) => {
        if (state === 'active') refresh();
      });
      return () => {
        active = false;
        listener.remove();
      };
    }, [supportsExactAlarmAccess]),
  );

  const requestExactAlarmAccess = async () => {
    if (exactAlarmRequest.current) return;
    exactAlarmRequest.current = true;
    setExactAlarmBusy(true);
    setExactAlarmError(false);
    try {
      setExactAlarm(await Notifications.requestExactAlarmPermissionsAsync());
    } catch {
      setExactAlarmError(true);
    } finally {
      exactAlarmRequest.current = false;
      setExactAlarmBusy(false);
    }
  };

  const prep = settings.defaultPrepMs / 1000;
  const rest = settings.defaultRestMs / 1000;
  const segs: [string, number][] = [
    [tokens.timer.prep.bg, prep],
    [tokens.timer.work.bg, 30],
    [tokens.timer.rest.bg, rest],
    [tokens.timer.work.bg, 30],
  ];
  const preview = (pack: SoundPackId) => {
    const cue = audioEngine.getWorkStartCueForPack(pack) ?? 'beep';
    void audioEngine.playCue(cue, {
      volume: settings.alertVolume,
      musicMode: settings.musicCoexistenceMode,
      vibrationEnabled: settings.vibrationEnabled,
    });
  };
  const status = (ok: boolean, label: string) => <Pill label={label} bg={ok ? c.workoutSoft : c.dangerSoft} fg={ok ? c.success : c.danger} />;

  return (
    <Screen testID="settings-timer-screen">
      <Header title={t('ui.settings.pages.timer')} back />
      <Card>
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'baseline',
          }}
        >
          <Txt variant="calloutStrong">{t('ui.settings.howBlockStarts')}</Txt>
          <Txt variant="caption" tone="tertiary">
            {t('ui.settings.preview')}
          </Txt>
        </View>
        <View
          style={{
            flexDirection: 'row',
            gap: 2,
            marginTop: 10,
            height: 28,
            borderRadius: 7,
            overflow: 'hidden',
          }}
        >
          {settings.countdownSeconds > 0 ? (
            <View
              style={{
                flex: settings.countdownSeconds,
                minWidth: 22,
                backgroundColor: c.sunken,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Txt variant="micro" tone="secondary">{`${settings.countdownSeconds}s`}</Txt>
            </View>
          ) : null}
          {segs.map(([col, d], i) =>
            d > 0 ? (
              <View
                key={i}
                style={{
                  flex: d,
                  backgroundColor: col,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Txt
                  variant="micro"
                  num
                  style={{
                    color: phaseInk(col).fg,
                    fontWeight: '700',
                  }}
                >
                  {f.mmss(d)}
                </Txt>
              </View>
            ) : null,
          )}
        </View>
        <View
          style={{
            flexDirection: 'row',
            gap: 12,
            marginTop: 10,
            flexWrap: 'wrap',
          }}
        >
          <Txt variant="caption" tone="secondary">
            {t(`ui.settings.packs.${settings.soundPackId}`)}
          </Txt>
          <Txt variant="caption" tone="secondary">
            {settings.ttsEnabled
              ? t('ui.settings.voiceRate', {
                  rate: settings.ttsSpeechRate.toLocaleString(f.locale, {
                    minimumFractionDigits: 1,
                  }),
                })
              : t('ui.settings.noVoice')}
          </Txt>
          <Txt variant="caption" tone="secondary">
            {settings.vibrationEnabled ? t('ui.settings.vibrates') : t('ui.settings.noVibration')}
          </Txt>
        </View>
      </Card>

      <Section title={t('ui.settings.newDefaults')} note={t('ui.settings.newDefaultsNote')}>
        <Group>
          <Row
            title={t('ui.workouts.phase.prep')}
            right={
              <Stepper
                value={prep}
                step={5}
                min={0}
                max={120}
                format={f.mmss}
                label={t('ui.workouts.phase.prep')}
                entry={{ kind: 'duration' }}
                onChange={(v) => void saveSettings({ defaultPrepMs: v * 1000 })}
              />
            }
          />
          <Row
            title={t('ui.workouts.phase.rest')}
            sub={t('ui.settings.betweenSets')}
            right={
              <Stepper
                value={rest}
                step={5}
                min={0}
                max={300}
                format={f.mmss}
                label={t('ui.workouts.phase.rest')}
                entry={{ kind: 'duration' }}
                onChange={(v) => void saveSettings({ defaultRestMs: v * 1000 })}
              />
            }
          />
          <Block title={t('ui.settings.countdownBefore')} sub={t('ui.settings.inSeconds')}>
            <Segmented
              options={[0, 3, 5, 10].map((s) => ({
                value: s,
                label: String(s),
              }))}
              value={settings.countdownSeconds}
              onChange={(v) => void saveSettings({ countdownSeconds: v as 0 | 3 | 5 | 10 })}
              unit={t('ui.settings.seconds')}
            />
          </Block>
        </Group>
      </Section>

      <Section title={t('ui.editor.blockEnd')}>
        <Group>
          <RadioRows
            options={(['AUTO', 'MANUAL_CONFIRM'] as BlockEndBehavior[]).map((b) => ({
              value: b,
              label: t(`ui.settings.blockEnd.${b}`),
              sub: t(`ui.settings.blockEndSub.${b}`),
            }))}
            value={settings.blockEndBehavior}
            onChange={(b) => void saveSettings({ blockEndBehavior: b })}
          />
        </Group>
      </Section>

      <Section title={t('ui.settings.soundPack')}>
        <Group>
          {PACKS.map((p, i) => (
            <View
              key={p}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                borderTopWidth: i ? StyleSheet.hairlineWidth * 2 : 0,
                borderTopColor: c.line,
              }}
            >
              <View style={{ flex: 1 }}>
                <RadioRows
                  options={[
                    {
                      value: p,
                      label: t(`ui.settings.packs.${p}`),
                      sub: t(`ui.settings.packsSub.${p}`),
                    },
                  ]}
                  value={settings.soundPackId}
                  onChange={(v) => void saveSettings({ soundPackId: v })}
                />
              </View>
              {p !== 'mute' ? (
                <Pressable
                  onPress={() => preview(p)}
                  accessibilityRole="button"
                  accessibilityLabel={t('ui.settings.listen', {
                    name: t(`ui.settings.packs.${p}`),
                  })}
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 20,
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginRight: 6,
                  }}
                >
                  <Play size={16} color={c.accent} fill={c.accent} strokeWidth={2} />
                </Pressable>
              ) : null}
            </View>
          ))}
        </Group>
      </Section>

      <Section title={t('ui.settings.withMusic')}>
        <Group>
          <RadioRows
            options={(['DUCK', 'MIX', 'VIBRATE_ONLY'] as MusicCoexistenceMode[]).map((m) => ({
              value: m,
              label: t(`ui.settings.music.${m}`),
              sub: t(`ui.settings.musicSub.${m}`),
            }))}
            value={settings.musicCoexistenceMode}
            onChange={(m) => void saveSettings({ musicCoexistenceMode: m })}
          />
        </Group>
      </Section>

      <Section title={t('ui.settings.voice')}>
        <Group>
          <Row
            title={t('ui.settings.voiceGuide')}
            sub={t('ui.settings.voiceGuideSub')}
            right={<Toggle value={settings.ttsEnabled} label={t('ui.settings.voiceGuide')} onChange={(v) => void saveSettings({ ttsEnabled: v })} />}
          />
          {settings.ttsEnabled ? (
            <>
              <Block title={t('ui.settings.speed')}>
                <Segmented
                  options={[0.8, 1.0, 1.2, 1.5].map((r) => ({
                    value: r,
                    label: r.toLocaleString(f.locale, {
                      minimumFractionDigits: 1,
                    }),
                  }))}
                  value={[0.8, 1.0, 1.2, 1.5].includes(settings.ttsSpeechRate) ? settings.ttsSpeechRate : -1}
                  onChange={(r) => void saveSettings({ ttsSpeechRate: r })}
                  unit={t('ui.settings.timesUnit')}
                />
              </Block>
              <Block title={t('ui.settings.timeWarnings')} sub={t('ui.settings.timeWarningsSub')}>
                <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                  {MARKS.map((m) => {
                    const on = settings.ttsWarnMarksSec.includes(m);
                    return (
                      <Chip
                        key={m}
                        label={`${m} s`}
                        selected={on}
                        onPress={() =>
                          void saveSettings({
                            ttsWarnMarksSec: on ? settings.ttsWarnMarksSec.filter((x) => x !== m) : [...settings.ttsWarnMarksSec, m].sort((a, b) => b - a),
                          })
                        }
                      />
                    );
                  })}
                  <Chip
                    label={t('ui.settings.halfway')}
                    selected={settings.ttsEventsMask.warnings}
                    onPress={() =>
                      void saveSettings({
                        ttsEventsMask: {
                          ...settings.ttsEventsMask,
                          warnings: !settings.ttsEventsMask.warnings,
                        },
                      })
                    }
                  />
                </View>
              </Block>
              <Row
                icon={Mic}
                title={t('ui.settings.voiceChoice')}
                value={(() => {
                  const list = voiceList ?? [];
                  const i = list.findIndex((v) => v.identifier === settings.ttsVoiceIdentifier);
                  if (i < 0) return t('ui.settings.voiceAuto');
                  return `${voiceLabel(list[i]!, i, t)} · ${t(`ui.settings.voiceQuality.${voiceQualityKey(list[i]!)}`)}`;
                })()}
                onPress={() => setVoiceOpen(true)}
                chevron
                testID="voice-choice-row"
              />
              <Row
                icon={Volume2}
                title={t('ui.settings.testVoice')}
                onPress={() =>
                  void audioEngine.speakInstruction(t('workouts.player.voiceCues.completed'), {
                    language: settings.ttsLanguageOverride ?? f.locale,
                    voiceIdentifier: settings.ttsVoiceIdentifier,
                    rate: settings.ttsSpeechRate,
                    volume: settings.alertVolume,
                    musicMode: settings.musicCoexistenceMode,
                    fallbackCue: 'complete',
                  })
                }
              />
            </>
          ) : null}
        </Group>
      </Section>

      <Section title={t('ui.settings.device')}>
        <Group>
          <Row
            tile={{ icon: Smartphone, bg: c.sunken, fg: c.text2 }}
            title={t('ui.settings.vibrationTransitions')}
            right={
              <Toggle
                value={settings.vibrationEnabled}
                label={t('ui.settings.vibrationTransitions')}
                onChange={(v) => void saveSettings({ vibrationEnabled: v })}
              />
            }
          />
          <Row
            tile={{ icon: Sun, bg: c.sunken, fg: c.text2 }}
            title={t('ui.settings.keepScreenOn')}
            sub={t('ui.settings.keepScreenOnSub')}
            right={
              <Toggle value={settings.keepAwakeEnabled} label={t('ui.settings.keepScreenOn')} onChange={(v) => void saveSettings({ keepAwakeEnabled: v })} />
            }
          />
        </Group>
      </Section>

      <Section title={t('ui.settings.diagnostics')}>
        <Group>
          <Row
            title={t('ui.settings.notifications')}
            right={
              perm === 'undetermined' ? (
                <Pill label={t('ui.settings.pending')} bg={c.warningSoft} fg={c.warning} />
              ) : (
                status(perm === 'granted', perm === 'granted' ? t('ui.settings.allowed') : t('ui.settings.blockedShort'))
              )
            }
          />
          <Row
            title={t('ui.settings.offlineVoices')}
            right={status(
              (voices ?? 0) > 0,
              voices == null ? '…' : voices > 0 ? t('ui.settings.available', { count: voices }) : t('ui.settings.noneAvailable'),
            )}
          />
          {supportsExactAlarmAccess && exactAlarm ? (
            <Block title={t('ui.settings.preciseReminders')} sub={t('ui.settings.preciseRemindersHelp')}>
              <Pill
                label={t(exactAlarm.granted ? 'ui.settings.preciseRemindersEnabled' : 'ui.settings.preciseRemindersApproximate')}
                bg={exactAlarm.granted ? c.workoutSoft : c.sunken}
                fg={exactAlarm.granted ? c.success : c.text2}
              />
              {!exactAlarm.granted && exactAlarm.canAskAgain ? (
                <View style={{ marginTop: 8 }}>
                  <Button
                    label={t('ui.settings.preciseRemindersOpen')}
                    kind="tonal"
                    block
                    disabled={exactAlarmBusy}
                    onPress={() => void requestExactAlarmAccess()}
                  />
                </View>
              ) : null}
              {exactAlarmError ? (
                <Txt variant="footnote" tone="secondary" oneLine={false} style={{ marginTop: 8 }}>
                  {t('ui.settings.preciseRemindersError')}
                </Txt>
              ) : null}
            </Block>
          ) : null}
          {perm !== 'granted' ? (
            <GroupBlock>
              <Txt variant="footnote" tone="secondary" oneLine={false} style={{ marginBottom: 10 }}>
                {t('ui.settings.permHelp')}
              </Txt>
              {perm === 'undetermined' ? (
                <Button
                  label={t('ui.settings.allowNotifications')}
                  kind="tonal"
                  block
                  onPress={() => void requestNotificationPermission().then(() => getNotificationPermissionStatus().then(setPerm))}
                />
              ) : (
                <Button label={t('ui.settings.openSystem')} kind="tonal" block onPress={() => void Linking.openSettings()} />
              )}
            </GroupBlock>
          ) : null}
        </Group>
      </Section>
      <VoiceSheet visible={voiceOpen} onClose={() => setVoiceOpen(false)} voices={voiceList ?? []} locale={settings.ttsLanguageOverride ?? f.locale} />
    </Screen>
  );
}
