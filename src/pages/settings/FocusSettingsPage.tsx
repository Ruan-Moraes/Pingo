import React from 'react';
import { useTranslation } from 'react-i18next';
import { useShallow } from 'zustand/react/shallow';
import { useFocusStore } from '@/app/store/useFocusStore';
import { FOCUS_LIMITS, FOCUS_PRESETS, type FocusPresetId, type FocusSettings } from '@/entities/focus';
import { Group, Header, Row, Screen, Section, Segmented, Stepper, Toggle } from '@/shared/ui/kit';
import type { StepperEntry } from '@/shared/lib/stepperEntry';
import { Block } from './settingsKit';

type PresetValue = FocusPresetId | 'custom';

const MIN_ENTRY: StepperEntry = { kind: 'integer', suffix: 'min' };
const COUNT_ENTRY: StepperEntry = { kind: 'integer' };

function presetOf(s: FocusSettings): PresetValue {
  for (const [id, p] of Object.entries(FOCUS_PRESETS) as [FocusPresetId, (typeof FOCUS_PRESETS)[FocusPresetId]][]) {
    if (p.workMin === s.workMin && p.shortBreakMin === s.shortBreakMin && p.longBreakMin === s.longBreakMin) return id;
  }
  return 'custom';
}

/** Focus (Pomodoro) settings: durations (with presets), automation, goal, feedback, hydration, strict mode. */
export function FocusSettingsPage() {
  const { t } = useTranslation();
  const { settings, dailyGoal, saveSettings, setDailyGoal } = useFocusStore(
    useShallow((s) => ({ settings: s.settings, dailyGoal: s.dailyGoal, saveSettings: s.saveSettings, setDailyGoal: s.setDailyGoal })),
  );
  const preset = presetOf(settings);
  const mins = (v: number) => t('ui.focus.settings.minutes', { count: v });
  const toggle = (key: keyof FocusSettings, label: string, sub?: string) => (
    <Row
      title={label}
      sub={sub}
      right={<Toggle value={settings[key] as boolean} onChange={(v) => saveSettings({ [key]: v })} label={label} testID={`focus-setting-${key}`} />}
    />
  );

  return (
    <Screen testID="settings-focus-screen">
      <Header title={t('ui.settings.pages.focus')} back />

      <Section title={t('ui.focus.settings.durations')} first>
        <Group>
          <Block>
            <Segmented
              options={(['classic', 'long', 'short', 'custom'] as PresetValue[]).map((p) => ({ value: p, label: t(`ui.focus.settings.presets.${p}`) }))}
              value={preset}
              onChange={(p) => {
                if (p !== 'custom') saveSettings({ ...FOCUS_PRESETS[p] });
              }}
              testIDPrefix="focus-preset"
            />
          </Block>
          <Row
            title={t('ui.focus.settings.work')}
            right={<Stepper value={settings.workMin} step={5} min={FOCUS_LIMITS.workMin.min} max={FOCUS_LIMITS.workMin.max} format={mins} label={t('ui.focus.settings.work')} entry={MIN_ENTRY} onChange={(v) => saveSettings({ workMin: v })} testID="focus-work" />}
          />
          <Row
            title={t('ui.focus.settings.shortBreak')}
            right={<Stepper value={settings.shortBreakMin} step={1} min={FOCUS_LIMITS.shortBreakMin.min} max={FOCUS_LIMITS.shortBreakMin.max} format={mins} label={t('ui.focus.settings.shortBreak')} entry={MIN_ENTRY} onChange={(v) => saveSettings({ shortBreakMin: v })} />}
          />
          <Row
            title={t('ui.focus.settings.longBreak')}
            right={<Stepper value={settings.longBreakMin} step={5} min={FOCUS_LIMITS.longBreakMin.min} max={FOCUS_LIMITS.longBreakMin.max} format={mins} label={t('ui.focus.settings.longBreak')} entry={MIN_ENTRY} onChange={(v) => saveSettings({ longBreakMin: v })} />}
          />
          <Row
            title={t('ui.focus.settings.longEvery')}
            right={<Stepper value={settings.longBreakEvery} min={FOCUS_LIMITS.longBreakEvery.min} max={FOCUS_LIMITS.longBreakEvery.max} format={(v) => t('ui.focus.settings.longEveryValue', { count: v })} label={t('ui.focus.settings.longEvery')} entry={COUNT_ENTRY} onChange={(v) => saveSettings({ longBreakEvery: v })} />}
          />
        </Group>
      </Section>

      <Section title={t('ui.focus.settings.goal')}>
        <Group>
          <Row
            title={t('ui.focus.settings.goal')}
            right={<Stepper value={dailyGoal} min={FOCUS_LIMITS.dailyGoal.min} max={FOCUS_LIMITS.dailyGoal.max} format={(v) => t('ui.focus.settings.goalValue', { count: v })} label={t('ui.focus.settings.goal')} entry={COUNT_ENTRY} onChange={setDailyGoal} testID="focus-goal" />}
          />
        </Group>
      </Section>

      <Section title={t('ui.focus.settings.automation')}>
        <Group>
          {toggle('autoStartBreaks', t('ui.focus.settings.autoBreaks'))}
          {toggle('autoStartFocus', t('ui.focus.settings.autoFocus'))}
        </Group>
      </Section>

      <Section title={t('ui.focus.settings.hydration')}>
        <Group>
          {toggle('breakWaterPrompt', t('ui.focus.settings.waterPrompt'), t('ui.focus.settings.waterPromptSub'))}
          {toggle('muteWaterReminders', t('ui.focus.settings.muteReminders'), t('ui.focus.settings.muteRemindersSub'))}
        </Group>
      </Section>

      <Section title={t('ui.focus.settings.feedback')}>
        <Group>
          {toggle('soundEnabled', t('ui.focus.settings.sound'))}
          {toggle('vibrationEnabled', t('ui.focus.settings.vibration'))}
          {toggle('keepAwake', t('ui.focus.settings.keepAwake'))}
          {toggle('strictMode', t('ui.focus.settings.strict'), t('ui.focus.settings.strictSub'))}
        </Group>
      </Section>
    </Screen>
  );
}
