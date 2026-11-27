import { useRouter } from 'expo-router';
import { Bell, Check, ChevronLeft, Droplet, Minus, Moon, Plus, Sun } from '@/shared/ui/icons';
import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, KeyboardAvoidingView, Pressable, ScrollView, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeInRight } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useHydroTempoStore } from '@/app/store/useHydroTempoStore';
import { useShallow } from 'zustand/react/shallow';
import type { ActivityLevel, BiologicalSex } from '@/entities/user-profile';
import { calculateScientificHydrationGoal } from '@/features/calculate-hydration-goal';
import { requestNotificationPermission } from '@/features/schedule-hydration-reminders';
import type { LocaleMode } from '@/shared/i18n';
import { volumeToCanonicalMl, formatVolume, mlToDisplayVolume, weightToCanonicalGrams, type VolumeUnit, type WeightUnit } from '@/shared/lib/units';
import { radius } from '@/shared/theme/scale';
import { useTheme } from '@/shared/theme/ThemeContext';
import { Button, Chip, Ring, Segmented, Txt } from '@/shared/ui/kit';
import { triggerHaptic } from '@/shared/ui/primitives';
import { hm } from '../settings/settingsKit';

/**
 * Onboarding: one question per screen, large title, a single pinned primary action and
 * sensible defaults already selected — the user can reach the app by tapping Continue only.
 */
const STEPS = ['welcome', 'name', 'sex', 'age', 'weight', 'activity', 'day', 'workouts', 'goal', 'reminders'] as const;
type Step = (typeof STEPS)[number];
const LOCALES: LocaleMode[] = ['pt-BR', 'en-US', 'es-ES'];
const ACTIVITIES: ActivityLevel[] = ['SEDENTARY', 'LIGHT', 'MODERATE', 'VERY_ACTIVE'];
const THIS_YEAR = new Date().getFullYear();
const VOL_STEP: Record<VolumeUnit, number> = { ml: 100, L: 0.1, fl_oz: 4 };

export function OnboardingPage() {
  const { t } = useTranslation();
  const router = useRouter();
  const { tokens } = useTheme();
  const c = tokens.c;
  const { profile, settings, effectiveLocale, saveProfile, saveSettings, setHydrationGoal, saveWorkoutGoalConfig } = useHydroTempoStore(
    useShallow((s) => ({
      profile: s.profile,
      settings: s.settings,
      effectiveLocale: s.effectiveLocale,
      saveProfile: s.saveProfile,
      saveSettings: s.saveSettings,
      setHydrationGoal: s.setHydrationGoal,
      saveWorkoutGoalConfig: s.saveWorkoutGoalConfig,
    })),
  );

  const [i, setI] = useState(0);
  const step: Step = STEPS[i]!;
  const [name, setName] = useState(profile.displayName ?? '');
  const [sex, setSex] = useState<BiologicalSex>(profile.biologicalSex);
  const [birthYear, setBirthYear] = useState(profile.birthYear ?? THIS_YEAR - 30);
  const [weight, setWeight] = useState(settings.weightUnit === 'kg' ? 70 : 154);
  const [activity, setActivity] = useState<ActivityLevel>(profile.activityLevel);
  const [wake, setWake] = useState(profile.wakeTimeMin);
  const [sleep, setSleep] = useState(profile.sleepTimeMin);
  const [weekly, setWeekly] = useState(3);
  const [manualGoal, setManualGoal] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const calc = useMemo(
    () =>
      calculateScientificHydrationGoal({
        weightGrams: weightToCanonicalGrams(weight, settings.weightUnit),
        biologicalSex: sex,
        birthYear,
        activityLevel: activity,
      }),
    [weight, settings.weightUnit, sex, birthYear, activity],
  );
  const unit = settings.volumeUnit;
  const calcDisplay = mlToDisplayVolume(calc.suggestedFluidGoalMl, unit);
  const goalDisplay = manualGoal ?? calcDisplay;
  const goalMl = manualGoal != null ? volumeToCanonicalMl(manualGoal, unit) : calc.suggestedFluidGoalMl;

  const next = () => {
    triggerHaptic('light');
    setI((v) => Math.min(STEPS.length - 1, v + 1));
  };
  const back = () => setI((v) => Math.max(0, v - 1));

  // Android back goes to the previous question instead of leaving the app.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (i === 0) return false;
      setI(i - 1);
      return true;
    });
    return () => sub.remove();
  }, [i]);

  const skipAll = async () => {
    await saveSettings({ onboardingCompleted: true });
    router.replace('/(tabs)');
  };

  const finish = async (askNotifications: boolean) => {
    if (busy) return;
    setBusy(true);
    saveProfile({
      displayName: name.trim() || null,
      biologicalSex: sex,
      weightGrams: weightToCanonicalGrams(weight, settings.weightUnit),
      weightOriginalVal: weight,
      weightOriginalUnit: settings.weightUnit,
      birthYear,
      activityLevel: activity,
      wakeTimeMin: wake,
      sleepTimeMin: sleep,
    });
    if (manualGoal != null) setHydrationGoal(manualGoal, unit, 'MANUAL');
    else setHydrationGoal(calcDisplay, unit, 'CALCULATED');
    saveWorkoutGoalConfig({
      goalType: 'WEEKLY_SESSIONS',
      targetValue: weekly,
      completionCriteria: 'PCT_80',
      minValidMinutes: 15,
      restDaysMask: 1,
    });
    if (askNotifications) {
      const granted = await requestNotificationPermission();
      await saveSettings({
        onboardingCompleted: true,
        remindersEnabled: granted,
      });
    } else {
      await saveSettings({ onboardingCompleted: true });
    }
    router.replace('/(tabs)');
  };

  const title = (text: string, body?: string) => (
    <View style={{ gap: 8, marginBottom: 28 }}>
      <Txt
        oneLine={false}
        accessibilityRole="header"
        style={{
          fontSize: 30,
          lineHeight: 36,
          fontWeight: '700',
          letterSpacing: -0.4,
          color: c.text,
        }}
      >
        {text}
      </Txt>
      {body ? (
        <Txt variant="body" tone="secondary" oneLine={false} style={{ lineHeight: 22 }}>
          {body}
        </Txt>
      ) : null}
    </View>
  );

  const firstName = name.trim().split(/\s+/)[0];
  let content: React.ReactNode;
  switch (step) {
    case 'welcome':
      content = (
        <View
          style={{
            flex: 1,
            justifyContent: 'center',
            alignItems: 'center',
            gap: 28,
            paddingBottom: 24,
          }}
        >
          <Ring progress={0.68} size={148} stroke={12} color={c.water} track={c.sunken}>
            <Droplet size={44} color={c.water} strokeWidth={1.8} />
          </Ring>
          <View style={{ gap: 10, alignItems: 'center' }}>
            <Txt
              oneLine={false}
              accessibilityRole="header"
              style={{
                fontSize: 32,
                lineHeight: 38,
                fontWeight: '700',
                letterSpacing: -0.5,
                textAlign: 'center',
                color: c.text,
              }}
            >
              {t('ui.onb.welcomeTitle')}
            </Txt>
            <Txt variant="body" tone="secondary" oneLine={false} style={{ textAlign: 'center', lineHeight: 22, maxWidth: 300 }}>
              {t('ui.onb.welcomeBody')}
            </Txt>
          </View>
        </View>
      );
      break;
    case 'name':
      content = (
        <>
          {title(t('ui.onb.nameTitle'), t('ui.onb.nameBody'))}
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder={t('ui.onb.namePlaceholder')}
            placeholderTextColor={c.text3}
            autoFocus
            autoCapitalize="words"
            autoComplete="given-name"
            textContentType="givenName"
            returnKeyType="next"
            onSubmitEditing={next}
            maxLength={40}
            accessibilityLabel={t('ui.onb.namePlaceholder')}
            testID="onboarding-name-input"
            style={{
              fontSize: 26,
              fontWeight: '600',
              color: c.text,
              paddingVertical: 12,
              borderBottomWidth: 2,
              borderBottomColor: name.trim() ? c.accent : c.line,
            }}
          />
        </>
      );
      break;
    case 'sex':
      content = (
        <>
          {title(
            t('ui.onb.sexTitle', {
              name: firstName ? `${firstName}, ` : '',
            }).replace(/^\S/, (m) => m.toUpperCase()),
            t('ui.onb.sexBody'),
          )}
          <ChoiceCards
            options={(['FEMALE', 'MALE', 'UNSPECIFIED'] as BiologicalSex[]).map((s) => ({ value: s, label: t(`ui.settings.sexes.${s}`) }))}
            value={sex}
            onChange={setSex}
          />
        </>
      );
      break;
    case 'age':
      content = (
        <>
          {title(t('ui.onb.ageTitle'), t('ui.onb.ageBody'))}
          <BigStepper
            value={birthYear}
            min={1920}
            max={THIS_YEAR - 10}
            onChange={setBirthYear}
            format={(v) => String(v)}
            caption={t('ui.onb.age', { count: THIS_YEAR - birthYear })}
            label={t('ui.onb.ageTitle')}
          />
        </>
      );
      break;
    case 'weight':
      content = (
        <>
          {title(t('ui.onb.weightTitle'), t('ui.onb.weightBody'))}
          <BigStepper
            value={weight}
            step={settings.weightUnit === 'kg' ? 0.5 : 1}
            min={settings.weightUnit === 'kg' ? 30 : 66}
            max={settings.weightUnit === 'kg' ? 250 : 550}
            onChange={(v) => setWeight(Math.round(v * 10) / 10)}
            format={(v) => v.toLocaleString(effectiveLocale)}
            suffix={settings.weightUnit}
            label={t('ui.onb.weightTitle')}
          />
          <View style={{ alignSelf: 'center', width: 160, marginTop: 24 }}>
            <Segmented
              options={(['kg', 'lb'] as WeightUnit[]).map((u) => ({
                value: u,
                label: u,
              }))}
              value={settings.weightUnit}
              onChange={(u) => {
                if (u === settings.weightUnit) return;
                setWeight(u === 'lb' ? Math.round(weight * 2.20462) : Math.round((weight / 2.20462) * 2) / 2);
                void saveSettings({ weightUnit: u });
              }}
            />
          </View>
        </>
      );
      break;
    case 'activity':
      content = (
        <>
          {title(t('ui.onb.activityTitle'), t('ui.onb.activityBody'))}
          <ChoiceCards
            options={ACTIVITIES.map((a) => ({
              value: a,
              label: t(`ui.settings.activity.${a}`),
              sub: t(`ui.settings.activitySub.${a}`),
            }))}
            value={activity}
            onChange={setActivity}
          />
        </>
      );
      break;
    case 'day':
      content = (
        <>
          {title(t('ui.onb.dayTitle'), t('ui.onb.dayBody'))}
          <View style={{ gap: 12 }}>
            <TimeCard icon={Sun} label={t('ui.onb.wake')} value={wake} onChange={setWake} />
            <TimeCard icon={Moon} label={t('ui.onb.sleep')} value={sleep} onChange={setSleep} />
          </View>
        </>
      );
      break;
    case 'workouts':
      content = (
        <>
          {title(t('ui.onb.workoutsTitle'), t('ui.onb.workoutsBody'))}
          <View style={{ alignItems: 'center', marginTop: 8, marginBottom: 28 }}>
            <Txt
              num
              style={{
                fontSize: 72,
                lineHeight: 80,
                fontWeight: '700',
                letterSpacing: -2,
                color: c.accent,
              }}
            >
              {weekly}
            </Txt>
            <Txt variant="headline" style={{ fontSize: 17 }}>
              {t('ui.onb.workoutsPerWeek', { count: weekly })}
            </Txt>
            <Txt variant="callout" tone="secondary" style={{ marginTop: 4 }}>
              {t(`ui.onb.pace.${weekly <= 2 ? 'light' : weekly <= 4 ? 'balanced' : weekly <= 6 ? 'intense' : 'daily'}`)}
            </Txt>
          </View>
          {/* One bar of 7: everything up to the choice fills in, so it reads as "how often" rather than as 7 separate buttons. */}
          <View
            accessibilityRole="radiogroup"
            style={{
              flexDirection: 'row',
              backgroundColor: c.surface,
              borderRadius: 18,
              padding: 4,
              gap: 4,
            }}
          >
            {[1, 2, 3, 4, 5, 6, 7].map((n) => {
              const on = weekly === n;
              const filled = n <= weekly;
              return (
                <Pressable
                  key={n}
                  onPress={() => {
                    if (!on) triggerHaptic('light');
                    setWeekly(n);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={t('ui.onb.workoutsPerWeek', { count: n })}
                  hitSlop={{ top: 8, bottom: 8 }}
                  style={{
                    flex: 1,
                    height: 48,
                    borderRadius: 14,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: on ? c.accent : filled ? c.accentSoft : 'transparent',
                  }}
                >
                  <Txt
                    num
                    style={{
                      fontSize: 17,
                      fontWeight: on ? '700' : '600',
                      color: on ? c.onAccent : filled ? c.accent : c.text2,
                    }}
                  >
                    {n}
                  </Txt>
                </Pressable>
              );
            })}
          </View>
        </>
      );
      break;
    case 'goal':
      content = (
        <>
          {title(t('ui.onb.goalTitle'), t('ui.onb.goalBody'))}
          <View style={{ alignItems: 'center', gap: 6 }}>
            <Ring progress={1} size={120} stroke={10} color={c.water} track={c.sunken}>
              <Droplet size={34} color={c.water} strokeWidth={1.8} />
            </Ring>
          </View>
          <BigStepper
            value={goalDisplay}
            step={VOL_STEP[unit]}
            min={unit === 'ml' ? 1000 : unit === 'L' ? 1 : 34}
            max={unit === 'ml' ? 6000 : unit === 'L' ? 6 : 200}
            onChange={(v) => setManualGoal(unit === 'L' ? Math.round(v * 10) / 10 : Math.round(v))}
            format={() => formatVolume(goalMl, unit, effectiveLocale)}
            caption={manualGoal != null ? t('ui.onb.goalAdjusted') : t('ui.onb.goalCalculated')}
            label={t('ui.onb.goalTitle')}
          />
          <View style={{ alignSelf: 'center', width: 210, marginTop: 20 }}>
            <Segmented
              options={(['ml', 'L', 'fl_oz'] as VolumeUnit[]).map((u) => ({
                value: u,
                label: u === 'fl_oz' ? 'fl oz' : u,
              }))}
              value={unit}
              onChange={(u) => {
                setManualGoal(null);
                void saveSettings({ volumeUnit: u });
              }}
            />
          </View>
        </>
      );
      break;
    case 'reminders':
      content = (
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <View
            style={{
              width: 72,
              height: 72,
              borderRadius: 22,
              backgroundColor: c.waterSoft,
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 24,
            }}
          >
            <Bell size={34} color={c.water} strokeWidth={1.8} />
          </View>
          {title(t('ui.onb.remindersTitle'), t('ui.onb.remindersBody'))}
        </View>
      );
      break;
  }

  const dock =
    step === 'welcome' ? (
      <View style={{ gap: 14 }}>
        {/* One line: the three languages; the one in use (device default included) is highlighted. "Automático" stays in Settings. */}
        <View style={{ flexDirection: 'row', gap: 6, justifyContent: 'center' }}>
          {LOCALES.map((l) => (
            <Chip key={l} label={t(`ui.settings.locales.${l}`)} selected={effectiveLocale === l} onPress={() => void saveSettings({ localeMode: l })} />
          ))}
        </View>
        <Button label={t('ui.onb.start')} block onPress={next} testID="onboarding-next-1" style={{ minHeight: 52 }} />
      </View>
    ) : step === 'reminders' ? (
      <View style={{ gap: 8 }}>
        <Button
          label={t('ui.onb.enable')}
          icon={Bell}
          block
          disabled={busy}
          onPress={() => void finish(true)}
          testID="onboarding-enable-notif"
          style={{ minHeight: 52 }}
        />
        <Button label={t('ui.onb.notNow')} kind="plain" block disabled={busy} onPress={() => void finish(false)} testID="onboarding-finish-btn" />
      </View>
    ) : (
      <Button
        label={t('ui.onb.continue')}
        block
        onPress={next}
        testID={step === 'name' ? 'onboarding-next-2' : step === 'goal' ? 'onboarding-next-3' : `onboarding-continue-${step}`}
        style={{ minHeight: 52 }}
      />
    );

  return (
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={{ flex: 1, backgroundColor: c.canvas }} testID="onboarding-screen">
      {/* `padding` on Android too: with edge-to-edge the window no longer resizes, and the keyboard hid Continue. */}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <View
          style={{
            height: 56,
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: 16,
            gap: 14,
          }}
        >
          <View style={{ width: 40 }}>
            {i > 0 ? (
              <Pressable
                onPress={back}
                accessibilityRole="button"
                accessibilityLabel={t('ui.onb.back')}
                hitSlop={8}
                style={({ pressed }) => ({
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: pressed ? c.sunken : c.surface,
                })}
              >
                <ChevronLeft size={22} color={c.text} strokeWidth={2.2} style={{ marginLeft: -2 }} />
              </Pressable>
            ) : null}
          </View>
          {/* Segmented progress: one short bar per question, so the remaining effort is visible at a glance. */}
          <View
            style={{
              flex: 1,
              flexDirection: 'row',
              gap: 4,
              opacity: i > 0 ? 1 : 0,
            }}
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel={t('ui.onb.stepA11y', {
              n: i,
              total: STEPS.length - 1,
            })}
          >
            {STEPS.slice(1).map((s, k) => (
              <View
                key={s}
                style={{
                  flex: 1,
                  height: 4,
                  borderRadius: 2,
                  backgroundColor: k < i ? c.accent : c.line,
                }}
              />
            ))}
          </View>
          {/* Fixed width so the progress bar keeps its length on the last step, where Skip is hidden. */}
          <View style={{ width: 72, alignItems: 'flex-end' }}>
            {step !== 'reminders' ? (
              <Pressable
                onPress={() => void skipAll()}
                accessibilityRole="button"
                hitSlop={8}
                testID="onboarding-skip-btn"
                style={({ pressed }) => ({
                  paddingHorizontal: 10,
                  height: 32,
                  borderRadius: 16,
                  justifyContent: 'center',
                  backgroundColor: pressed ? c.sunken : 'transparent',
                })}
              >
                <Txt variant="calloutStrong" tone="secondary">
                  {t('ui.onb.skip')}
                </Txt>
              </Pressable>
            ) : null}
          </View>
        </View>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            flexGrow: 1,
            paddingHorizontal: 24,
            paddingTop: 20,
            paddingBottom: 16,
          }}
        >
          <Animated.View key={step} entering={i === 0 ? FadeIn.duration(300) : FadeInRight.duration(260)} style={{ flex: 1 }}>
            {content}
          </Animated.View>
        </ScrollView>
        <View style={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12 }}>{dock}</View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** Large centered value with round −/+ buttons: one number per screen, easy to hit with a thumb. */
function BigStepper({
  value,
  onChange,
  step = 1,
  min,
  max,
  format,
  suffix,
  caption,
  label,
}: {
  value: number;
  onChange: (v: number) => void;
  step?: number;
  min: number;
  max: number;
  format: (v: number) => string;
  suffix?: string;
  caption?: string;
  label: string;
}) {
  const { tokens } = useTheme();
  const c = tokens.c;
  const set = (v: number) => {
    const n = Math.max(min, Math.min(max, Math.round(v * 100) / 100));
    if (n !== value) triggerHaptic('light');
    onChange(n);
  };
  const btn = (dir: -1 | 1) => {
    const disabled = dir < 0 ? value <= min : value >= max;
    const Icon = dir < 0 ? Minus : Plus;
    return (
      <Pressable
        onPress={() => set(value + dir * step)}
        onLongPress={() => set(value + dir * step * 10)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`${dir < 0 ? '−' : '+'}${step}`}
        hitSlop={6}
        style={({ pressed }) => ({
          width: 56,
          height: 56,
          borderRadius: 28,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: pressed ? c.sunken : c.surface,
          opacity: disabled ? 0.4 : 1,
        })}
      >
        <Icon size={24} color={c.text} strokeWidth={2.2} />
      </Pressable>
    );
  };
  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{
        text: `${format(value)}${suffix ? ` ${suffix}` : ''}`,
      }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => set(value + (e.nativeEvent.actionName === 'increment' ? step : -step))}
      style={{ alignItems: 'center', marginTop: 12 }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 18,
          alignSelf: 'stretch',
        }}
      >
        {btn(-1)}
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Txt
            num
            style={{
              fontSize: 56,
              fontWeight: '700',
              letterSpacing: -1,
              color: c.text,
            }}
          >
            {format(value)}
            {suffix ? <Txt style={{ fontSize: 22, fontWeight: '600', color: c.text2 }}>{` ${suffix}`}</Txt> : null}
          </Txt>
        </View>
        {btn(1)}
      </View>
      {caption ? (
        <Txt variant="callout" tone="secondary" style={{ marginTop: 6 }}>
          {caption}
        </Txt>
      ) : null}
    </View>
  );
}

function TimeCard({ icon: Icon, label, value, onChange }: { icon: typeof Sun; label: string; value: number; onChange: (v: number) => void }) {
  const { tokens } = useTheme();
  const c = tokens.c;
  const btn = (dir: -1 | 1) => (
    <Pressable
      onPress={() => {
        triggerHaptic('light');
        onChange((value + dir * 15 + 1440) % 1440);
      }}
      accessibilityRole="button"
      accessibilityLabel={`${label} ${dir < 0 ? '−' : '+'}15 min`}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? c.line : c.sunken,
      })}
    >
      {dir < 0 ? <Minus size={20} color={c.text} strokeWidth={2.2} /> : <Plus size={20} color={c.text} strokeWidth={2.2} />}
    </Pressable>
  );
  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: hm(value) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => onChange((value + (e.nativeEvent.actionName === 'increment' ? 15 : -15) + 1440) % 1440)}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: c.surface,
        borderRadius: radius.l,
        padding: 14,
      }}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 12,
          backgroundColor: c.sunken,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon size={20} color={c.text2} strokeWidth={2} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt variant="footnote" tone="secondary">
          {label}
        </Txt>
        <Txt num style={{ fontSize: 28, fontWeight: '700', color: c.text }}>
          {hm(value)}
        </Txt>
      </View>
      {btn(-1)}
      {btn(1)}
    </View>
  );
}

/** Large separate cards for a single choice: easy to hit, clear selected state (tint + border + check). */
function ChoiceCards<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string; sub?: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  const { tokens } = useTheme();
  const c = tokens.c;
  return (
    <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => {
              if (!on) triggerHaptic('light');
              onChange(o.value);
            }}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={o.sub ? `${o.label}, ${o.sub}` : o.label}
            testID={`onboarding-choice-${o.value}`}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              minHeight: o.sub ? 72 : 60,
              paddingVertical: 14,
              paddingLeft: 18,
              paddingRight: 16,
              borderRadius: radius.l,
              borderWidth: 2,
              borderColor: on ? c.accent : 'transparent',
              backgroundColor: on ? c.accentSoft : pressed ? c.sunken : c.surface,
            })}
          >
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Txt variant="headline" style={{ fontSize: 17, color: on ? c.accent : c.text }}>
                {o.label}
              </Txt>
              {o.sub ? (
                <Txt variant="footnote" tone="secondary" oneLine={false}>
                  {o.sub}
                </Txt>
              ) : null}
            </View>
            <View
              style={{
                width: 24,
                height: 24,
                borderRadius: 12,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: on ? c.accent : 'transparent',
                borderWidth: on ? 0 : 2,
                borderColor: c.line,
              }}
            >
              {on ? <Check size={15} color={c.onAccent} strokeWidth={3} /> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}
