import { Brain, Check, ChevronLeft, ChevronRight, Droplet, Moon, MoreHorizontal, Plus, Timer, Trash2 } from '@/shared/ui/icons';
import { router } from 'expo-router';
import { getFocusMonthDays } from '@/entities/focus';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { useHydroTempoStore } from '@/app/store/useHydroTempoStore';
import { useShallow } from 'zustand/react/shallow';
import { getMonthCalendarSummaries } from '@/entities/goal';
import { getHydrationProgressForDate } from '@/entities/hydration-log';
import { getSessionsForDate, type WorkoutSessionRecord } from '@/entities/workout-session';
import { fromCalendarDateKey, toCalendarDateKey } from '@/shared/lib/logicalDate';
import { useFormat } from '@/shared/lib/useFormat';
import { radius } from '@/shared/theme/scale';
import { useTheme } from '@/shared/theme/ThemeContext';
import { Bar, Button, ConfirmSheet, Group, Header, IconButton, LinkButton, Row, Screen, Section, Segmented, Sheet, Txt, useIsland } from '@/shared/ui/kit';
import { CustomWaterSheet } from '@/pages/today-overview/CustomWaterSheet';
import { DayLogsSheet } from './DayLogsSheet';
import { RetroWaterSheet } from './RetroWaterSheet';
import { TrendsView } from './TrendsView';
import { formatDate, dateFormatter } from '@/shared/lib/dateFormat';
import { readAt } from '@/shared/lib/readAt';

export function HistoryPage() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const c = tokens.c;
  const f = useFormat();
  const island = useIsland();
  const { todayLogicalDate, settings, dataRevision, removeSessionRecord, toggleRestDayOnDate, logCustomWater } = useHydroTempoStore(
    useShallow((s) => ({
      todayLogicalDate: s.todayLogicalDate,
      settings: s.settings,
      dataRevision: s.dataRevision,
      removeSessionRecord: s.removeSessionRecord,
      toggleRestDayOnDate: s.toggleRestDayOnDate,
      logCustomWater: s.logCustomWater,
    })),
  );

  const [tab, setTab] = useState<'cal' | 'trend'>('cal');
  const today = fromCalendarDateKey(todayLogicalDate);
  const [ym, setYm] = useState({ y: today.getFullYear(), m: today.getMonth() });
  const [selected, setSelected] = useState(todayLogicalDate);
  const [sheet, setSheet] = useState<null | 'retro' | 'retroCustom' | 'logs' | { session: WorkoutSessionRecord } | { delete: WorkoutSessionRecord }>(null);

  const month = useMemo(() => {
    return readAt(dataRevision, () => {
      return getMonthCalendarSummaries(ym.y, ym.m);
    });
  }, [ym, dataRevision]);
  const dayHydration = useMemo(() => {
    return readAt(dataRevision, () => {
      return getHydrationProgressForDate(selected);
    });
  }, [selected, dataRevision]);
  const sessions = useMemo(() => {
    return readAt(dataRevision, () => {
      return getSessionsForDate(selected);
    });
  }, [selected, dataRevision]);
  // Focus days for the calendar dot and the day's record row.
  const focusMonth = useMemo(() => readAt(dataRevision, () => getFocusMonthDays(ym.y, ym.m)), [ym, dataRevision]);
  const focusDay = focusMonth?.get(selected) ?? null;
  const daySummary = month.get(selected);

  const isCurrentMonth = ym.y === today.getFullYear() && ym.m === today.getMonth();
  const monthTitle = dateFormatter(f.locale, {
    month: 'long',
    year: 'numeric',
  }).format(new Date(ym.y, ym.m, 15));
  const shift = (d: number) => {
    const n = new Date(ym.y, ym.m + d, 1);
    setYm({ y: n.getFullYear(), m: n.getMonth() });
  };
  const goToday = () => {
    setYm({ y: today.getFullYear(), m: today.getMonth() });
    setSelected(todayLogicalDate);
  };

  /* ---------- calendar ---------- */
  const first = new Date(ym.y, ym.m, 1);
  const total = new Date(ym.y, ym.m + 1, 0).getDate();
  const offset = (first.getDay() - settings.firstDayOfWeek + 7) % 7;
  const headers = Array.from({ length: 7 }, (_, i) =>
    formatDate(new Date(2024, 0, 7 + ((i + settings.firstDayOfWeek) % 7)), f.locale, { weekday: 'narrow' }).toUpperCase(),
  );
  const cells: (string | null)[] = [...Array(offset).fill(null)];
  for (let d = 1; d <= total; d++) cells.push(toCalendarDateKey(new Date(ym.y, ym.m, d)));
  while (cells.length % 7) cells.push(null);

  const sel = fromCalendarDateKey(selected);
  const selTitle = (() => {
    const wd = formatDate(sel, f.locale, { weekday: 'long' }).split('-')[0] ?? '';
    return `${wd.charAt(0).toUpperCase()}${wd.slice(1)}, ${formatDate(sel, f.locale, { day: 'numeric', month: 'long' })}`;
  })();
  const waterMl = dayHydration.consumedEffectiveMl;
  const goalMl = dayHydration.totalGoalMl;
  const waterPct = goalMl > 0 ? Math.round((waterMl / goalMl) * 100) : 0;
  const waterMet = waterMl >= goalMl && goalMl > 0;
  const status = daySummary?.workoutDayStatus ?? 'NONE';
  const isRest = status === 'REST_DAY' || !!daySummary?.isManualRestDay;
  const mainSession = sessions[0];
  const workout = (() => {
    if (status === 'MET' && mainSession)
      return {
        label: t('ui.history.done'),
        sub: `${mainSession.workoutNameSnapshot} · ${f.human(mainSession.effectiveActiveMs / 1000)}`,
        icon: Check,
        color: c.workout,
        strong: true,
      };
    if (status === 'PARTIAL' && mainSession)
      return {
        label: t('ui.history.partial'),
        sub: t('ui.workouts.ofPlanned', {
          done: f.human(mainSession.effectiveActiveMs / 1000),
          planned: f.human(mainSession.plannedDurationMs / 1000),
        }),
        icon: Timer,
        color: c.workout,
        strong: true,
      };
    if (isRest)
      return {
        label: t('ui.history.rest'),
        sub: t('ui.history.streakKept'),
        icon: Moon,
        color: c.text2,
        strong: true,
      };
    return {
      label: t('ui.history.noWorkout'),
      sub: t('ui.history.noSession'),
      icon: Timer,
      color: c.text3,
      strong: false,
    };
  })();

  return (
    <>
      <Screen testID="history-screen">
        <Header large title={t('tabs.history')} />
        <Segmented
          options={[
            { value: 'cal' as const, label: t('ui.history.calendar') },
            { value: 'trend' as const, label: t('ui.history.trends') },
          ]}
          value={tab}
          onChange={setTab}
        />

        {tab === 'trend' ? (
          <TrendsView />
        ) : (
          <>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginTop: 18,
                marginBottom: 8,
              }}
            >
              <IconButton icon={ChevronLeft} label={t('ui.history.prevMonth')} onPress={() => shift(-1)} />
              <Txt variant="headline">{monthTitle.charAt(0).toUpperCase() + monthTitle.slice(1)}</Txt>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                {selected !== todayLogicalDate || !isCurrentMonth ? <LinkButton label={t('common.today')} onPress={goToday} /> : null}
                <IconButton
                  icon={ChevronRight}
                  label={t('ui.history.nextMonth')}
                  color={isCurrentMonth ? c.line : c.text}
                  onPress={isCurrentMonth ? undefined : () => shift(1)}
                />
              </View>
            </View>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {headers.map((h, i) => (
                <View
                  key={`h${i}`}
                  style={{
                    width: `${100 / 7}%`,
                    alignItems: 'center',
                    paddingBottom: 6,
                  }}
                >
                  <Txt variant="caption" tone="tertiary" style={{ fontWeight: '600' }}>
                    {h}
                  </Txt>
                </View>
              ))}
              {cells.map((key, i) => {
                if (!key) return <View key={`e${i}`} style={{ width: `${100 / 7}%`, height: 50 }} />;
                const s = month.get(key);
                const future = key > todayLogicalDate;
                const isSel = key === selected;
                const isToday = key === todayLogicalDate;
                const goal = (s?.hydrationBaseGoalMl ?? 0) + (s?.hydrationWorkoutBonusMl ?? 0);
                const wp = goal > 0 ? (s?.hydrationConsumedMl ?? 0) / goal : 0;
                const st = s?.workoutDayStatus;
                const rest = st === 'REST_DAY' || s?.isManualRestDay;
                const d = Number(key.slice(8));
                const a11y = [
                  `${d} ${monthTitle}`,
                  wp >= 1
                    ? t('ui.history.a11yWaterMet')
                    : wp > 0
                      ? t('ui.history.a11yWaterPct', {
                          pct: Math.round(wp * 100),
                        })
                      : '',
                  st === 'MET' ? t('ui.history.a11yDone') : st === 'PARTIAL' ? t('ui.history.a11yPartial') : rest ? t('ui.history.a11yRest') : '',
                ]
                  .filter(Boolean)
                  .join(', ');
                return (
                  <Pressable
                    key={key}
                    disabled={future}
                    onPress={() => setSelected(key)}
                    accessibilityRole="button"
                    accessibilityLabel={a11y}
                    accessibilityState={{ selected: isSel, disabled: future }}
                    style={{
                      width: `${100 / 7}%`,
                      alignItems: 'center',
                      gap: 3,
                      paddingTop: 4,
                      paddingBottom: 6,
                      opacity: future ? 0.35 : 1,
                    }}
                  >
                    <View
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 16,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: isSel ? c.accent : 'transparent',
                        borderWidth: !isSel && isToday ? 1.5 : 0,
                        borderColor: c.accent,
                      }}
                    >
                      <Txt
                        variant="callout"
                        num
                        style={{
                          color: isSel ? c.onAccent : c.text,
                          fontWeight: isSel || isToday ? '700' : '400',
                        }}
                      >
                        {d}
                      </Txt>
                    </View>
                    <View
                      style={{
                        width: 20,
                        height: 3,
                        borderRadius: 2,
                        backgroundColor: c.sunken,
                        overflow: 'hidden',
                      }}
                    >
                      {!future ? (
                        <View
                          style={{
                            height: '100%',
                            width: `${Math.min(100, wp * 100)}%`,
                            backgroundColor: c.water,
                            opacity: wp >= 1 ? 1 : 0.55,
                          }}
                        />
                      ) : null}
                    </View>
                    <View
                      style={{
                        height: 6,
                        flexDirection: 'row',
                        gap: 3,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {!future && focusMonth?.get(key)?.completed ? (
                        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c.focus }} />
                      ) : null}
                      {future ? null : st === 'MET' ? (
                        <View
                          style={{
                            width: 6,
                            height: 6,
                            borderRadius: 3,
                            backgroundColor: c.workout,
                          }}
                        />
                      ) : st === 'PARTIAL' ? (
                        <View
                          style={{
                            width: 6,
                            height: 6,
                            borderRadius: 3,
                            borderWidth: 1.5,
                            borderColor: c.workout,
                          }}
                        />
                      ) : rest ? (
                        <Moon size={9} color={c.text3} strokeWidth={2} />
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>

            <View
              accessible
              accessibilityLabel={t('ui.history.legend')}
              style={{
                flexDirection: 'row',
                justifyContent: 'center',
                gap: 16,
                marginTop: 10,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View
                  style={{
                    width: 14,
                    height: 3,
                    borderRadius: 2,
                    backgroundColor: c.water,
                  }}
                />
                <Txt variant="caption" tone="secondary">
                  {t('ui.history.water')}
                </Txt>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: 4,
                    backgroundColor: c.workout,
                  }}
                />
                <Txt variant="caption" tone="secondary">
                  {t('ui.history.workout')}
                </Txt>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: 4,
                    borderWidth: 1.5,
                    borderColor: c.workout,
                  }}
                />
                <Txt variant="caption" tone="secondary">
                  {t('ui.history.partial')}
                </Txt>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Moon size={12} color={c.text2} strokeWidth={2} />
                <Txt variant="caption" tone="secondary">
                  {t('ui.history.rest')}
                </Txt>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.focus }} />
                <Txt variant="caption" tone="secondary">
                  {t('ui.focus.calendarLegend')}
                </Txt>
              </View>
            </View>

            <View
              style={{
                marginTop: 24,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <Txt variant="title3" style={{ flexShrink: 1 }}>
                {selTitle}
              </Txt>
              {selected === todayLogicalDate ? (
                <View
                  style={{
                    backgroundColor: c.accentSoft,
                    paddingVertical: 3,
                    paddingHorizontal: 9,
                    borderRadius: 999,
                  }}
                >
                  <Txt variant="caption" style={{ color: c.accent, fontWeight: '600' }}>
                    {t('common.today')}
                  </Txt>
                </View>
              ) : null}
            </View>
            <View
              style={{
                flexDirection: 'row',
                backgroundColor: c.surface,
                borderRadius: radius.l,
                marginTop: 12,
              }}
            >
              <View style={{ flex: 1, padding: 14, minWidth: 0 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Droplet size={15} color={c.water} strokeWidth={2} />
                  <Txt variant="footnote" tone="secondary" style={{ fontWeight: '500' }}>
                    {t('ui.history.water')}
                  </Txt>
                </View>
                <Txt
                  num
                  style={{
                    fontSize: 24,
                    fontWeight: '700',
                    letterSpacing: -0.5,
                    marginTop: 6,
                  }}
                >
                  {f.vol(waterMl)}
                </Txt>
                <Txt
                  variant="footnote"
                  style={{
                    marginTop: 2,
                    color: waterMet ? c.success : c.text2,
                    fontWeight: waterMet ? '600' : '400',
                  }}
                >
                  {waterMet
                    ? t('ui.history.goalMet')
                    : t('ui.history.pctOf', {
                        pct: waterPct,
                        goal: f.vol(goalMl),
                      })}
                </Txt>
                <View style={{ marginTop: 10 }}>
                  <Bar progress={waterPct / 100} color={waterMet ? c.success : c.water} track={c.sunken} />
                </View>
              </View>
              <View style={{ width: 1, backgroundColor: c.line }} />
              <View style={{ flex: 1, padding: 14, minWidth: 0 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <workout.icon size={15} color={workout.color} strokeWidth={2} />
                  <Txt variant="footnote" tone="secondary" style={{ fontWeight: '500' }}>
                    {t('ui.history.workout')}
                  </Txt>
                </View>
                <Txt
                  style={
                    workout.strong
                      ? {
                          fontSize: 24,
                          fontWeight: '700',
                          letterSpacing: -0.5,
                          marginTop: 6,
                        }
                      : {
                          fontSize: 20,
                          fontWeight: '600',
                          marginTop: 10,
                          color: c.text2,
                        }
                  }
                >
                  {workout.label}
                </Txt>
                <Txt variant="footnote" tone="secondary" style={{ marginTop: 2 }}>
                  {workout.sub}
                </Txt>
              </View>
            </View>

            <Section title={t('ui.history.records')}>
              <Group>
                {sessions.map((s) => (
                  <Row
                    key={s.id}
                    icon={Timer}
                    title={s.workoutNameSnapshot}
                    sub={`${t(`ui.workouts.status.${s.status}`)} · ${f.human(s.effectiveActiveMs / 1000)}`}
                    right={<IconButton icon={MoreHorizontal} label={t('ui.history.sessionActions')} onPress={() => setSheet({ session: s })} />}
                  />
                ))}
                {focusDay ? (
                  <Row
                    icon={Brain}
                    title={t('ui.focus.title')}
                    sub={t('ui.focus.dayFocus', { count: focusDay.completed, min: Math.round(focusDay.focusMs / 60_000) })}
                    chevron
                    onPress={() => router.push('/focus/history')}
                    testID="history-day-focus"
                  />
                ) : null}
                <Row
                  icon={Droplet}
                  title={t('ui.history.waterEntries', {
                    count: dayHydration.logs.length,
                  })}
                  sub={t('ui.history.tapToEdit')}
                  chevron
                  onPress={() => setSheet('logs')}
                />
              </Group>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                <Button label={t('ui.history.water')} kind="tonal" size="sm" icon={Plus} onPress={() => setSheet('retro')} testID="history-retro-btn" />
                {sessions.length === 0 ? (
                  <Button
                    label={isRest ? t('ui.history.removeRest') : t('ui.history.rest')}
                    kind="tonal"
                    size="sm"
                    icon={Moon}
                    onPress={() => toggleRestDayOnDate(selected)}
                  />
                ) : null}
              </View>
            </Section>
          </>
        )}
      </Screen>

      <RetroWaterSheet visible={sheet === 'retro'} dateKey={selected} onClose={() => setSheet(null)} onCustom={() => setSheet('retroCustom')} />
      <CustomWaterSheet
        visible={sheet === 'retroCustom'}
        fixedDate={selected}
        onClose={() => setSheet('retro')}
        onSubmit={(ml, bev, when) => {
          logCustomWater({
            value: ml,
            unit: 'ml',
            beverageType: bev,
            logicalDate: selected,
            loggedAtIso: when?.loggedAtIso,
          });
          island.show({
            title: t('ui.history.retroAdded', {
              volume: f.vol(ml),
              date: f.shortDate(sel),
            }),
            tone: 'water',
          });
          setSheet('retro');
        }}
      />
      <DayLogsSheet visible={sheet === 'logs'} dateKey={selected} onClose={() => setSheet(null)} />
      <Sheet visible={!!sheet && typeof sheet === 'object' && 'session' in sheet} onClose={() => setSheet(null)} title={t('ui.history.session')}>
        <Group>
          <Row
            icon={Trash2}
            danger
            title={t('ui.history.deleteSession')}
            onPress={() => sheet && typeof sheet === 'object' && 'session' in sheet && setSheet({ delete: sheet.session })}
          />
        </Group>
      </Sheet>
      <ConfirmSheet
        visible={!!sheet && typeof sheet === 'object' && 'delete' in sheet}
        onClose={() => setSheet(null)}
        icon={Trash2}
        tone="danger"
        title={t('ui.history.deleteTitle')}
        body={t('ui.history.deleteBody')}
        confirmLabel={t('ui.history.deleteSession')}
        onConfirm={() => {
          if (sheet && typeof sheet === 'object' && 'delete' in sheet) {
            removeSessionRecord(sheet.delete.id);
            island.show({
              title: t('ui.history.sessionDeleted'),
              tone: 'neutral',
              icon: Trash2,
            });
          }
        }}
      />
    </>
  );
}
