import { Droplet, User } from '@/shared/ui/icons';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TextInput, View } from 'react-native';
import { useHydroTempoStore } from '@/app/store/useHydroTempoStore';
import { useShallow } from 'zustand/react/shallow';
import type { ActivityLevel, BiologicalSex } from '@/entities/user-profile';
import type { DayRolloverMode } from '@/shared/lib/logicalDate';
import { gramsToDisplayWeight, weightToCanonicalGrams } from '@/shared/lib/units';
import { useFormat } from '@/shared/lib/useFormat';
import { font, radius } from '@/shared/theme/scale';
import { useTheme } from '@/shared/theme/ThemeContext';
import { Card, Group, Header, Row, Screen, Section, Segmented, Stepper, Txt } from '@/shared/ui/kit';
import { Block, RadioRows, hm } from './settingsKit';

const ACTIVITIES: ActivityLevel[] = ['SEDENTARY', 'LIGHT', 'MODERATE', 'VERY_ACTIVE'];

/** Profile & routine: every field saves on change (no "Save" button). */
export function ProfileSettingsPage() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const c = tokens.c;
  const f = useFormat();
  const { profile, settings, todayHydration, saveProfile } = useHydroTempoStore(
    useShallow((s) => ({
      profile: s.profile,
      settings: s.settings,
      todayHydration: s.todayHydration,
      saveProfile: s.saveProfile,
    })),
  );
  const [name, setName] = useState(profile.displayName ?? '');
  const unit = settings.weightUnit;
  const weight = profile.weightGrams
    ? gramsToDisplayWeight(profile.weightGrams, unit, profile.weightOriginalVal, profile.weightOriginalUnit)
    : unit === 'kg'
      ? 70
      : 154;
  const year = profile.birthYear ?? new Date().getFullYear() - 30;
  const age = new Date().getFullYear() - year;
  const awake = (profile.sleepTimeMin - profile.wakeTimeMin + 1440) % 1440;
  const left = (profile.wakeTimeMin / 1440) * 100;
  const width = (awake / 1440) * 100;

  const setWeight = (v: number) =>
    saveProfile({
      weightGrams: weightToCanonicalGrams(v, unit),
      weightOriginalVal: v,
      weightOriginalUnit: unit,
    });

  return (
    <Screen testID="settings-profile-screen">
      <Header title={t('ui.settings.pages.profile')} back />
      <Card style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
        <View
          style={{
            width: 60,
            height: 60,
            borderRadius: 30,
            backgroundColor: c.accentSoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {name.trim() ? (
            <Txt style={{ fontSize: 24, fontWeight: '700', color: c.accent }}>{name.trim().charAt(0).toUpperCase()}</Txt>
          ) : (
            <User size={28} color={c.accent} strokeWidth={2} />
          )}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <TextInput
            value={name}
            onChangeText={setName}
            onEndEditing={() => saveProfile({ displayName: name.trim() || null })}
            placeholder={t('ui.settings.namePlaceholder')}
            placeholderTextColor={c.text3}
            accessibilityLabel={t('ui.settings.namePlaceholder')}
            style={{
              fontSize: font.title3,
              fontWeight: '700',
              color: c.text,
              padding: 0,
            }}
            maxLength={40}
          />
          <Txt variant="footnote" tone="secondary">
            {t('ui.settings.nameHint')}
          </Txt>
        </View>
      </Card>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          marginTop: 12,
          marginHorizontal: 2,
        }}
      >
        <Droplet size={15} color={c.water} strokeWidth={2} />
        <Txt variant="footnote" tone="secondary" style={{ flex: 1 }}>
          {t('ui.settings.calculatedGoal')}{' '}
          <Txt variant="footnoteStrong" num>
            {f.vol(todayHydration.baseGoalMl)}/{t('ui.settings.day')}
          </Txt>
        </Txt>
      </View>

      <Section title={t('ui.settings.body')}>
        <Group>
          <Row
            title={t('ui.settings.weight')}
            right={
              <Stepper
                value={weight}
                step={unit === 'kg' ? 0.5 : 1}
                min={unit === 'kg' ? 30 : 66}
                max={unit === 'kg' ? 250 : 550}
                onChange={(v) => setWeight(Math.round(v * 10) / 10)}
                format={(v) => `${v.toLocaleString(f.locale)} ${unit}`}
                label={t('ui.settings.weight')}
                entry={{ kind: 'decimal', decimals: 1, suffix: unit }}
              />
            }
          />
          <Row
            title={t('ui.settings.birth')}
            sub={t('ui.settings.age', { count: age })}
            right={
              <Stepper
                value={year}
                min={1920}
                max={new Date().getFullYear() - 10}
                onChange={(v) => saveProfile({ birthYear: v })}
                label={t('ui.settings.birth')}
                entry={{ kind: 'integer' }}
              />
            }
          />
          <Block title={t('ui.settings.sex')} sub={t('ui.settings.sexSub')}>
            <Segmented
              options={(['FEMALE', 'MALE', 'UNSPECIFIED'] as BiologicalSex[]).map((s) => ({ value: s, label: t(`ui.settings.sexes.${s}`) }))}
              value={profile.biologicalSex}
              onChange={(s) => saveProfile({ biologicalSex: s })}
            />
          </Block>
        </Group>
      </Section>

      <Section title={t('ui.settings.routine')} note={t('ui.settings.routineNote')}>
        <Group>
          <RadioRows
            options={ACTIVITIES.map((a) => ({
              value: a,
              label: t(`ui.settings.activity.${a}`),
              sub: t(`ui.settings.activitySub.${a}`),
            }))}
            value={profile.activityLevel}
            onChange={(a) => saveProfile({ activityLevel: a })}
          />
        </Group>
      </Section>

      <Section
        title={t('ui.settings.yourDay')}
        note={profile.dayRolloverMode === 'AUTO_SLEEP' ? t('ui.settings.rolloverSleepNote') : t('ui.settings.rolloverMidnightNote')}
      >
        <Group>
          <Block>
            <View
              style={{
                height: 10,
                borderRadius: 5,
                backgroundColor: c.sunken,
                overflow: 'hidden',
              }}
            >
              {left + width <= 100 ? (
                <View
                  style={{
                    position: 'absolute',
                    left: `${left}%`,
                    width: `${width}%`,
                    top: 0,
                    bottom: 0,
                    backgroundColor: c.water,
                  }}
                />
              ) : (
                <>
                  <View
                    style={{
                      position: 'absolute',
                      left: `${left}%`,
                      right: 0,
                      top: 0,
                      bottom: 0,
                      backgroundColor: c.water,
                    }}
                  />
                  <View
                    style={{
                      position: 'absolute',
                      left: 0,
                      width: `${left + width - 100}%`,
                      top: 0,
                      bottom: 0,
                      backgroundColor: c.water,
                    }}
                  />
                </>
              )}
            </View>
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                marginTop: 4,
              }}
            >
              {['00h', '06h', '12h', '18h', '24h'].map((h) => (
                <Txt key={h} variant="caption" tone="tertiary" num>
                  {h}
                </Txt>
              ))}
            </View>
            <Txt variant="footnote" tone="secondary" style={{ marginTop: 6 }}>
              {t('ui.settings.awakeFor', {
                h: Math.floor(awake / 60),
                m: awake % 60 ? ` ${awake % 60} min` : '',
              })}
            </Txt>
          </Block>
          <Row
            title={t('ui.settings.wake')}
            right={
              <Stepper
                value={profile.wakeTimeMin}
                step={15}
                onChange={(v) => saveProfile({ wakeTimeMin: (v + 1440) % 1440 })}
                format={hm}
                label={t('ui.settings.wake')}
                entry={{ kind: 'clock' }}
              />
            }
          />
          <Row
            title={t('ui.settings.sleep')}
            right={
              <Stepper
                value={profile.sleepTimeMin}
                step={15}
                onChange={(v) => saveProfile({ sleepTimeMin: (v + 1440) % 1440 })}
                format={hm}
                label={t('ui.settings.sleep')}
                entry={{ kind: 'clock' }}
              />
            }
          />
          <Block title={t('ui.settings.rollover')} sub={t('ui.settings.rolloverSub')}>
            <Segmented
              options={(['AUTO_SLEEP', 'MIDNIGHT'] as DayRolloverMode[]).map((m) => ({ value: m, label: t(`ui.settings.rollovers.${m}`) }))}
              value={profile.dayRolloverMode}
              onChange={(m) => saveProfile({ dayRolloverMode: m })}
            />
          </Block>
        </Group>
      </Section>
      <View style={{ height: radius.l }} />
    </Screen>
  );
}
