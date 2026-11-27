import { useLocalSearchParams, useRouter } from 'expo-router';
import { Check, CircleDashed, Copy, MoreHorizontal, Pencil, Play, Share2, Star, Trash2, Volume2, X } from '@/shared/ui/icons';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useHydroTempoStore } from '@/app/store/useHydroTempoStore';
import { useShallow } from 'zustand/react/shallow';
import { calculateBlocksTotalDurationMs } from '@/entities/workout';
import { getSessionsForWorkout } from '@/entities/workout-session';
import { loadBackupModule } from '@/features/backup-restore-data/lazy';
import { useFormat } from '@/shared/lib/useFormat';
import { useTheme } from '@/shared/theme/ThemeContext';
import { Button, ConfirmSheet, EmptyState, Group, Header, IconButton, Row, Screen, Section, Sheet, Txt, useIsland } from '@/shared/ui/kit';
import { Timeline, useBlockSummary } from './timeline';
import { formatDate } from '@/shared/lib/dateFormat';
import { readAt } from '@/shared/lib/readAt';

const STAR = '#E8A400';

export function WorkoutDetailPage() {
  const { t } = useTranslation();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { tokens } = useTheme();
  const c = tokens.c;
  const f = useFormat();
  const island = useIsland();
  const insets = useSafeAreaInsets();
  const summary = useBlockSummary();
  const { workouts, dataRevision, toggleFavorite, cloneWorkout, removeWorkout, prepareWorkoutExecution } = useHydroTempoStore(
    useShallow((s) => ({
      workouts: s.workouts,
      dataRevision: s.dataRevision,
      toggleFavorite: s.toggleFavorite,
      cloneWorkout: s.cloneWorkout,
      removeWorkout: s.removeWorkout,
      prepareWorkoutExecution: s.prepareWorkoutExecution,
    })),
  );
  const [sheet, setSheet] = useState<null | 'more' | 'delete'>(null);

  const workout = workouts.find((w) => w.id === id) ?? null;
  const sessions = useMemo(() => {
    return readAt(dataRevision, () => {
      return id ? getSessionsForWorkout(id).slice(0, 10) : [];
    });
  }, [id, dataRevision]);

  if (!workout) {
    return (
      <Screen>
        <Header title="" back />
        <EmptyState icon={X} title={t('ui.workouts.notFound')} />
      </Screen>
    );
  }

  const o = workout.overrides;
  const hasOverrides = !!o && Object.values(o).some((v) => v != null);
  const blockMs = (i: number) => calculateBlocksTotalDurationMs([workout.blocks[i]!]);

  return (
    <>
      <Screen
        testID="workout-detail-screen"
        dock={
          <View
            style={{
              paddingTop: 10,
              paddingHorizontal: 18,
              paddingBottom: Math.max(insets.bottom, 16) + 10,
              backgroundColor: c.canvas,
            }}
          >
            <Button
              label={t('ui.workouts.startWorkout')}
              icon={Play}
              block
              testID="detail-start-btn"
              onPress={() => {
                if (prepareWorkoutExecution(workout.id)) router.push('/workouts/player');
              }}
            />
          </View>
        }
      >
        <Header
          title=""
          back
          right={
            <>
              <IconButton
                icon={Star}
                size={21}
                color={workout.isFavorite ? STAR : c.text}
                fill={workout.isFavorite ? STAR : 'none'}
                label={workout.isFavorite ? t('ui.workouts.unfavorite') : t('ui.workouts.favoriteAdd')}
                onPress={() => toggleFavorite(workout.id)}
              />
              <IconButton
                icon={Pencil}
                label={t('common.edit')}
                onPress={() =>
                  router.push({
                    pathname: '/workouts/editor',
                    params: { id: workout.id },
                  })
                }
              />
              <IconButton icon={MoreHorizontal} size={22} label={t('ui.workouts.moreActions')} onPress={() => setSheet('more')} />
            </>
          }
        />
        <Txt variant="footnote" tone="secondary" style={{ fontWeight: '500' }}>
          {t(`workouts.categories.${workout.category}`)}
        </Txt>
        <Txt variant="largeTitle" oneLine={false} style={{ marginTop: 2, marginBottom: 4 }}>
          {workout.name}
        </Txt>
        <Txt variant="body" tone="secondary" num>
          {f.human(workout.cachedTotalDurationMs / 1000)} · {t('ui.today.blocks', { count: workout.blocks.length })}
        </Txt>
        <Timeline blocks={workout.blocks} legend style={{ marginTop: 16 }} />
        {workout.notes ? (
          <Txt variant="callout" tone="secondary" oneLine={false} style={{ marginTop: 12 }}>
            {workout.notes}
          </Txt>
        ) : null}

        <Section title={t('ui.workouts.structure')}>
          <Group>
            {workout.blocks.map((b, i) => (
              <Row key={b.id} title={`${i + 1}. ${b.name}`} sub={summary(b)} value={f.mmss(blockMs(i) / 1000)} />
            ))}
          </Group>
        </Section>

        <Section title={t('ui.workouts.behavior')}>
          <Group>
            <Row
              icon={Volume2}
              title={t('ui.workouts.soundVoiceColors')}
              sub={hasOverrides ? t('ui.workouts.customized') : t('ui.workouts.usingGlobal')}
              value={hasOverrides ? t('ui.workouts.custom') : t('ui.workouts.default')}
              chevron
              onPress={() =>
                router.push({
                  pathname: '/workouts/editor',
                  params: { id: workout.id },
                })
              }
            />
          </Group>
        </Section>

        <Section title={t('ui.workouts.history')}>
          <Group>
            {sessions.length === 0 ? (
              <View style={{ padding: 18, alignItems: 'center' }}>
                <Txt variant="callout" tone="secondary">
                  {t('ui.workouts.noRuns')}
                </Txt>
              </View>
            ) : (
              sessions.map((s) => {
                const d = new Date(s.startedAt);
                const wd = formatDate(d, f.locale, { weekday: 'short' });
                const label = `${wd.charAt(0).toUpperCase()}${wd.slice(1)}, ${f.shortDate(d)} · ${f.time(d)}`;
                const done = s.status === 'COMPLETED';
                return (
                  <Row
                    key={s.id}
                    title={label}
                    sub={`${t(`ui.workouts.status.${s.status}`)} · ${t('ui.workouts.ofPlanned', {
                      done: f.human(s.effectiveActiveMs / 1000),
                      planned: f.human(s.plannedDurationMs / 1000),
                    })}`}
                    right={done ? <Check size={18} color={c.success} strokeWidth={2} /> : <CircleDashed size={18} color={c.warning} strokeWidth={2} />}
                  />
                );
              })
            )}
          </Group>
        </Section>
      </Screen>

      <Sheet visible={sheet === 'more'} onClose={() => setSheet(null)} title={t('ui.workouts.workout')}>
        <Group>
          <Row
            icon={Copy}
            title={t('common.duplicate')}
            onPress={() => {
              const cl = cloneWorkout(workout.id);
              setSheet(null);
              if (cl) {
                island.show({
                  title: t('ui.workouts.duplicated'),
                  tone: 'success',
                });
                router.push(`/workouts/${cl.id}`);
              }
            }}
          />
          <Row
            icon={Share2}
            title={t('ui.workouts.exportPreset')}
            onPress={() => {
              setSheet(null);
              void loadBackupModule().then((m) => m.exportWorkoutPresetFile(workout.id));
            }}
          />
          <Row icon={Trash2} danger title={t('ui.workouts.delete')} onPress={() => setSheet('delete')} />
        </Group>
      </Sheet>
      <ConfirmSheet
        visible={sheet === 'delete'}
        onClose={() => setSheet(null)}
        icon={Trash2}
        tone="danger"
        title={t('ui.workouts.deleteTitle')}
        body={t('ui.workouts.deleteBody')}
        confirmLabel={t('ui.workouts.delete')}
        onConfirm={() => {
          removeWorkout(workout.id);
          router.back();
          island.show({
            title: t('ui.workouts.deleted'),
            tone: 'neutral',
            icon: Trash2,
          });
        }}
      />
    </>
  );
}
