import { useRouter } from 'expo-router';
import { ChevronDown, ChevronUp, Play, Plus, Search, Star, Timer } from '@/shared/ui/icons';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useHydroTempoStore } from '@/app/store/useHydroTempoStore';
import { useShallow } from 'zustand/react/shallow';
import type { Workout, WorkoutCategory } from '@/entities/workout';
import { useFormat } from '@/shared/lib/useFormat';
import { font, radius } from '@/shared/theme/scale';
import { useTheme } from '@/shared/theme/ThemeContext';
import { Button, Chip, EmptyState, Header, IconButton, LinkButton, ListItem, Screen, Section, Txt } from '@/shared/ui/kit';
import { QuickTimerSheet } from './QuickTimerSheet';
import { QUICK_DEFAULTS, fromParams, quickLabel, toParams, type QuickConfig } from './quickTimers';
import { Timeline } from './timeline';

const STAR = '#E8A400';

export function WorkoutsPage() {
  const { t } = useTranslation();
  const router = useRouter();
  const { tokens } = useTheme();
  const c = tokens.c;
  const f = useFormat();
  const { workouts, recentQuickTimers, moveWorkout, prepareWorkoutExecution, prepareQuickTimerExecution } = useHydroTempoStore(
    useShallow((s) => ({
      workouts: s.workouts,
      recentQuickTimers: s.recentQuickTimers,
      moveWorkout: s.moveWorkout,
      prepareWorkoutExecution: s.prepareWorkoutExecution,
      prepareQuickTimerExecution: s.prepareQuickTimerExecution,
    })),
  );

  const [filter, setFilter] = useState<'ALL' | 'FAV' | WorkoutCategory>('ALL');
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [organize, setOrganize] = useState(false);
  const [quick, setQuick] = useState<QuickConfig | null>(null);

  /** Each tile shows the last configuration used for that mode, or the default. */
  const quickTiles = useMemo(
    () =>
      QUICK_DEFAULTS.map((d) => {
        const last = recentQuickTimers.find((r) => r.mode === d.mode);
        return last ? fromParams(last) : d;
      }),
    [recentQuickTimers],
  );
  const usedCats = useMemo(() => Array.from(new Set(workouts.map((w) => w.category))), [workouts]);
  const list = useMemo(
    () =>
      workouts.filter(
        (w) =>
          (filter === 'ALL' || (filter === 'FAV' ? w.isFavorite : w.category === filter)) &&
          (!search.trim() || w.name.toLowerCase().includes(search.trim().toLowerCase())),
      ),
    [workouts, filter, search],
  );

  const startQuick = (q: QuickConfig) => {
    prepareQuickTimerExecution(toParams(q, `${t(`ui.quick.modes.${q.mode}`)} ${quickLabel(q, t('ui.quick.free'))}`, t(`ui.quick.modes.${q.mode}`)));
    setQuick(null);
    router.push('/workouts/player');
  };
  const play = (w: Workout) => {
    if (prepareWorkoutExecution(w.id)) router.push('/workouts/player');
  };

  return (
    <Screen testID="workouts-screen">
      <Header
        large
        title={t('tabs.workouts')}
        right={
          <>
            <IconButton
              icon={Search}
              size={22}
              label={t('ui.workouts.search')}
              onPress={() => {
                setSearchOpen((v) => !v);
                setSearch('');
              }}
            />
            <IconButton
              icon={Plus}
              size={24}
              accent
              label={t('workouts.newWorkout')}
              onPress={() => router.push('/workouts/editor')}
              testID="create-workout-btn"
            />
          </>
        }
      />
      {searchOpen ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            backgroundColor: c.sunken,
            borderRadius: radius.m,
            paddingLeft: 12,
            paddingRight: 6,
            height: 40,
            marginBottom: 6,
          }}
        >
          <Search size={18} color={c.text3} strokeWidth={2} />
          <TextInput
            autoFocus
            value={search}
            onChangeText={setSearch}
            placeholder={t('ui.workouts.searchPlaceholder')}
            placeholderTextColor={c.text3}
            accessibilityLabel={t('ui.workouts.searchPlaceholder')}
            style={{ flex: 1, color: c.text, fontSize: font.body }}
            returnKeyType="search"
          />
          <LinkButton
            label={t('common.cancel')}
            onPress={() => {
              setSearchOpen(false);
              setSearch('');
            }}
          />
        </View>
      ) : null}

      <Section title={t('ui.workouts.quickTitle')} first={!searchOpen}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {quickTiles.map((q, i) => {
            const name = t(`ui.quick.modes.${q.mode}`);
            const cfg = quickLabel(q, t('ui.quick.free'));
            return (
              <Pressable
                key={q.mode}
                onPress={() => setQuick(q)}
                accessibilityRole="button"
                accessibilityLabel={t('ui.workouts.configureA11y', {
                  name,
                  cfg,
                })}
                testID={`quick-tile-${q.mode}`}
                style={({ pressed }) => ({
                  width: i === 4 ? '100%' : '48.8%',
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  borderRadius: radius.l,
                  backgroundColor: pressed ? c.sunken : c.surface,
                  paddingVertical: 12,
                  paddingLeft: 14,
                  paddingRight: 12,
                })}
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Txt variant="calloutStrong">{name}</Txt>
                  <Txt variant="footnote" tone="secondary" num>
                    {cfg}
                  </Txt>
                </View>
                <Pressable
                  onPress={() => startQuick(q)}
                  accessibilityRole="button"
                  accessibilityLabel={t('ui.workouts.startNowA11y', { name })}
                  hitSlop={4}
                  style={({ pressed }) => ({
                    width: 40,
                    height: 40,
                    borderRadius: 20,
                    backgroundColor: c.accentSoft,
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginVertical: -4,
                    marginRight: -2,
                    opacity: pressed ? 0.7 : 1,
                  })}
                >
                  <Play size={15} color={c.accent} fill={c.accent} strokeWidth={2} />
                </Pressable>
              </Pressable>
            );
          })}
        </View>
      </Section>

      <Section
        title={t('ui.workouts.mine')}
        action={
          list.length > 1 || organize ? (
            <LinkButton label={organize ? t('common.done') : t('ui.workouts.organize')} onPress={() => setOrganize((v) => !v)} />
          ) : null
        }
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginHorizontal: -18, marginBottom: 10 }}
          contentContainerStyle={{ paddingHorizontal: 18, gap: 6 }}
        >
          <Chip label={t('common.all')} selected={filter === 'ALL'} onPress={() => setFilter('ALL')} />
          <Chip label={t('common.favorites')} selected={filter === 'FAV'} onPress={() => setFilter('FAV')} />
          {usedCats.map((cat) => (
            <Chip key={cat} label={t(`workouts.categories.${cat}`)} selected={filter === cat} onPress={() => setFilter(cat)} />
          ))}
        </ScrollView>

        {list.length ? (
          <View
            style={{
              backgroundColor: c.surface,
              borderRadius: radius.l,
              overflow: 'hidden',
            }}
          >
            {list.map((w, wi) => {
              const cat = t(`workouts.categories.${w.category}`);
              const dur = f.human(w.cachedTotalDurationMs / 1000);
              const blocks = t('ui.today.blocks', { count: w.blocks.length });
              const previous = list[wi - 1];
              const next = list[wi + 1];
              const content = (
                <>
                  {wi > 0 ? (
                    <View
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        right: 0,
                        height: StyleSheet.hairlineWidth * 2,
                        backgroundColor: c.line,
                      }}
                    />
                  ) : null}
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                      }}
                    >
                      {w.isFavorite ? <Star size={14} color={STAR} fill={STAR} strokeWidth={2} /> : null}
                      <Txt variant="headline" style={{ flexShrink: 1 }}>
                        {w.name}
                      </Txt>
                    </View>
                    <Txt variant="footnote" tone="secondary" num style={{ marginTop: 2 }}>
                      {cat} · {blocks} · {dur}
                    </Txt>
                    <Timeline blocks={w.blocks} height={4} maxWidth={180} style={{ marginTop: 8 }} />
                  </View>
                  {organize ? (
                    <>
                      <IconButton
                        icon={ChevronUp}
                        label={t('ui.workouts.moveUp', { name: w.name })}
                        color={previous ? c.text : c.line}
                        onPress={previous ? () => moveWorkout(w.id, previous.id) : undefined}
                      />
                      <IconButton
                        icon={ChevronDown}
                        label={t('ui.workouts.moveDown', { name: w.name })}
                        color={next ? c.text : c.line}
                        onPress={next ? () => moveWorkout(w.id, next.id) : undefined}
                      />
                    </>
                  ) : (
                    <Pressable
                      onPress={() => play(w)}
                      accessibilityRole="button"
                      accessibilityLabel={t('ui.today.startA11y', {
                        name: w.name,
                      })}
                      style={({ pressed }) => ({
                        width: 42,
                        height: 42,
                        borderRadius: 21,
                        backgroundColor: c.accent,
                        alignItems: 'center',
                        justifyContent: 'center',
                        opacity: pressed ? 0.85 : 1,
                      })}
                    >
                      <Play size={18} color={c.onAccent} fill={c.onAccent} strokeWidth={2} />
                    </Pressable>
                  )}
                </>
              );
              if (organize) {
                return (
                  <ListItem key={w.id}>
                    <View testID={`workout-row-${wi}`} style={styles.workoutRow}>
                      {content}
                    </View>
                  </ListItem>
                );
              }

              // Animated item: reordering in "Organizar" slides rows instead of jumping.
              return (
                <ListItem key={w.id}>
                  <Pressable
                    onPress={() => router.push(`/workouts/${w.id}`)}
                    accessibilityRole="button"
                    accessibilityLabel={`${w.name}, ${cat}, ${dur}${w.isFavorite ? `, ${t('ui.workouts.favorite')}` : ''}`}
                    testID={`workout-row-${wi}`}
                    style={({ pressed }) => [styles.workoutRow, pressed && { backgroundColor: c.sunken }]}
                  >
                    {content}
                  </Pressable>
                </ListItem>
              );
            })}
          </View>
        ) : (
          <EmptyState
            icon={Timer}
            title={workouts.length ? t('ui.workouts.emptyFilter') : t('ui.workouts.emptyTitle')}
            body={workouts.length ? t('ui.workouts.emptyFilterBody') : t('ui.workouts.emptyBody')}
            action={<Button label={t('ui.workouts.create')} icon={Plus} onPress={() => router.push('/workouts/editor')} />}
          />
        )}
      </Section>
      <QuickTimerSheet initial={quick} onClose={() => setQuick(null)} onStart={startQuick} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  workoutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingLeft: 14,
    paddingRight: 10,
  },
});
