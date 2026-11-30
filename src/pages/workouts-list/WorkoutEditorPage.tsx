import { useLocalSearchParams, useRouter } from 'expo-router';
import { ChevronDown, ChevronRight, ChevronUp, Copy, Pencil, Plus, RotateCcw, SlidersHorizontal, Timer, Trash2, Zap, type LucideIcon } from '@/shared/ui/icons';
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, TextInput, View, type TextInputProps } from 'react-native';
import { useHydroTempoStore } from '@/app/store/useHydroTempoStore';
import { useShallow } from 'zustand/react/shallow';
import {
  calculateBlocksTotalDurationMs,
  getWorkoutById,
  type BlockMode,
  type StyleBehaviorOverrides,
  type WorkoutBlock,
  type WorkoutBlockExercise,
  type WorkoutCategory,
} from '@/entities/workout';
import { generateId } from '@/shared/lib/id';
import { useFormat } from '@/shared/lib/useFormat';
import { font, radius } from '@/shared/theme/scale';
import { useTheme } from '@/shared/theme/ThemeContext';
import { Button, Chip, ConfirmSheet, Field, Group, GroupBlock, Row, Screen, Section, Segmented, Sheet, Stepper, Toggle, Txt, useIsland } from '@/shared/ui/kit';
import { Timeline, useBlockSummary } from './timeline';

/** Keeps a block consistent with its mode (circuit = one exercise per set, continuous ≥ 1 min). */
function normalizeBlock(u: WorkoutBlock, exerciseName: (index: number) => string): WorkoutBlock {
  if (u.blockMode === 'CIRCUIT') {
    const want = Math.max(1, u.setsCount);
    const ex: WorkoutBlockExercise[] = [...u.exercises];
    while (ex.length < want) ex.push({ id: generateId('ex'), setOrder: ex.length, exerciseName: exerciseName(ex.length + 1) });
    u = { ...u, exercises: ex.slice(0, want) };
  }
  if (u.blockMode === 'CONTINUOUS' && u.workDurationMs < 60_000) u = { ...u, workDurationMs: 300_000 };
  return u;
}

/**
 * Text field that keeps its own text: typing never re-renders the whole editor (blocks, steppers, timeline).
 * The parent reads the latest value from `onCommit` (a ref) when saving.
 */
const DraftInput = memo(function DraftInput({ initial, onCommit, ...props }: Omit<TextInputProps, 'value' | 'onChangeText'> & { initial: string; onCommit: (v: string) => void }) {
  const [v, setV] = useState(initial);
  return (
    <TextInput
      {...props}
      value={v}
      onChangeText={(x) => {
        setV(x);
        onCommit(x);
      }}
    />
  );
});

/** Compact block action: icon-only (move up/down) or icon + label (duplicate, remove), on a tinted pill. */
function BlockAction({
  icon: Icon,
  label,
  onPress,
  showLabel,
  danger,
}: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  showLabel?: boolean;
  danger?: boolean;
}) {
  const { tokens } = useTheme();
  const c = tokens.c;
  const fg = danger ? c.danger : c.accent;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        height: 36,
        minWidth: 36,
        paddingHorizontal: showLabel ? 12 : 0,
        justifyContent: 'center',
        borderRadius: radius.pill,
        backgroundColor: danger ? c.dangerSoft : c.sunken,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Icon size={17} color={fg} strokeWidth={2} />
      {showLabel ? (
        <Txt variant="footnoteStrong" style={{ color: fg }}>
          {label}
        </Txt>
      ) : null}
    </Pressable>
  );
}

/** Icon of each block mode (editor and "add block" sheet). */
const MODE_ICON: Record<BlockMode, LucideIcon> = { CONTINUOUS: Timer, INTERVAL: Zap, CIRCUIT: RotateCcw };

const CATEGORIES: WorkoutCategory[] = ['HIIT', 'TABATA', 'CALISTHENICS', 'STRENGTH', 'JUMP_ROPE', 'RUNNING', 'STRETCHING', 'FUNCTIONAL', 'OTHER'];
type Tri = 'global' | 'on' | 'off';

/**
 * One exercise of a circuit block: its number, an editable name and a pencil. Tapping anywhere on the row
 * (the pencil included) puts the cursor in the name and selects it, so it can be retyped at once.
 */
function ExerciseNameRow({ index, name, label, onChange }: { index: number; name: string; label: string; onChange: (v: string) => void }) {
  const { tokens } = useTheme();
  const c = tokens.c;
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [editing, setEditing] = useState(false);
  const edit = () => input.current?.focus();
  return (
    <Pressable onPress={edit} accessible={false} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 2 }}>
      <Txt variant="callout" tone="tertiary" num style={{ width: 18 }}>
        {index + 1}
      </Txt>
      <TextInput
        ref={input}
        value={name}
        onChangeText={onChange}
        selectTextOnFocus
        returnKeyType="done"
        onFocus={() => setEditing(true)}
        onBlur={() => setEditing(false)}
        accessibilityLabel={label}
        style={{ flex: 1, color: c.text, fontSize: font.callout, paddingVertical: 6 }}
      />
      <Pressable
        onPress={edit}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={({ pressed }) => ({ padding: 6, opacity: pressed ? 0.5 : 1 })}
      >
        <Pencil size={16} color={editing ? c.accent : c.text3} strokeWidth={2} />
      </Pressable>
    </Pressable>
  );
}

export function WorkoutEditorPage() {
  const { t } = useTranslation();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { tokens } = useTheme();
  const c = tokens.c;
  const f = useFormat();
  const island = useIsland();
  const { settings, saveWorkout } = useHydroTempoStore(useShallow((s) => ({ settings: s.settings, saveWorkout: s.saveWorkout })));
  const existing = useMemo(() => (id ? getWorkoutById(id) : null), [id]);

  const nameRef = useRef(existing?.name ?? '');
  const [category, setCategory] = useState<WorkoutCategory>(existing?.category ?? 'HIIT');
  const notesRef = useRef(existing?.notes ?? '');
  const [overrides, setOverrides] = useState<StyleBehaviorOverrides>(existing?.overrides ?? {});
  const [customize, setCustomize] = useState(!!existing?.overrides && Object.values(existing.overrides).some((v) => v != null));
  const [blocks, setBlocks] = useState<WorkoutBlock[]>(
    existing?.blocks ?? [
      {
        id: generateId('blk'),
        sortOrder: 0,
        name: t('ui.editor.blockN', { n: 1 }),
        blockMode: 'INTERVAL',
        prepDurationMs: settings.defaultPrepMs,
        workDurationMs: 20_000,
        restDurationMs: 10_000,
        setsCount: 8,
        cyclesCount: 1,
        cycleRestDurationMs: 0,
        blockRestDurationMs: 0,
        exercises: [],
      },
    ],
  );
  const [open, setOpen] = useState<string | null>(() => blocks[0]?.id ?? null);
  const [dirty, setDirty] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [addOpen, setAddOpen] = useState(false);

  const total = useMemo(() => calculateBlocksTotalDurationMs(blocks), [blocks]);
  // Setting the same value again is a no-op render, so this is cheap after the first edit.
  const touch = useCallback(() => setDirty(true), []);
  const exerciseName = useCallback((index: number) => t('workouts.editor.exercisePlaceholder', { index }), [t]);
  const commitName = useCallback(
    (v: string) => {
      nameRef.current = v;
      touch();
    },
    [touch],
  );
  const commitNotes = useCallback(
    (v: string) => {
      notesRef.current = v;
      touch();
    },
    [touch],
  );
  const blocksRef = useRef(blocks);
  useEffect(() => {
    blocksRef.current = blocks;
  }, [blocks]);

  // Callbacks are keyed by block id and stable, so a memoized block only re-renders when its own data changes.
  const updateBlock = useCallback(
    (id: string, patch: Partial<WorkoutBlock>) => {
      touch();
      setBlocks((prev) => prev.map((b) => (b.id === id ? normalizeBlock({ ...b, ...patch }, exerciseName) : b)));
    },
    [touch, exerciseName],
  );
  const addBlock = (mode: BlockMode) => {
    touch();
    const n = blocks.length;
    const base: WorkoutBlock =
      mode === 'CONTINUOUS'
        ? {
            id: generateId('blk'),
            sortOrder: n,
            name: t('ui.editor.blockN', { n: n + 1 }),
            blockMode: mode,
            prepDurationMs: 5000,
            workDurationMs: 600_000,
            restDurationMs: 0,
            setsCount: 1,
            cyclesCount: 1,
            cycleRestDurationMs: 0,
            blockRestDurationMs: 30_000,
            exercises: [],
          }
        : {
            id: generateId('blk'),
            sortOrder: n,
            name: t('ui.editor.blockN', { n: n + 1 }),
            blockMode: mode,
            prepDurationMs: 5000,
            workDurationMs: 30_000,
            restDurationMs: 15_000,
            setsCount: 4,
            cyclesCount: 2,
            cycleRestDurationMs: 30_000,
            blockRestDurationMs: 30_000,
            exercises: [],
          };
    // Circuit exercises are created with the block (no deferred second update).
    setBlocks((prev) => [...prev, normalizeBlock(base, exerciseName)]);
    setOpen(base.id);
  };
  const moveBlock = useCallback(
    (id: string, d: -1 | 1) => {
      touch();
      setBlocks((prev) => {
        const i = prev.findIndex((b) => b.id === id);
        if (i < 0 || !prev[i + d]) return prev;
        const cp = [...prev];
        [cp[i], cp[i + d]] = [cp[i + d]!, cp[i]!];
        return cp;
      });
    },
    [touch],
  );
  const dupBlock = useCallback(
    (id: string) => {
      touch();
      const newId = generateId('blk');
      setBlocks((prev) => {
        const i = prev.findIndex((b) => b.id === id);
        if (i < 0) return prev;
        const src = prev[i]!;
        return [...prev.slice(0, i + 1), { ...src, id: newId, name: `${src.name} (2)`, exercises: src.exercises.map((e) => ({ ...e, id: generateId('ex') })) }, ...prev.slice(i + 1)];
      });
      setOpen(newId);
    },
    [touch],
  );
  const removeBlock = useCallback(
    (id: string) => {
      const i = blocksRef.current.findIndex((b) => b.id === id);
      const removed = blocksRef.current[i];
      if (!removed) return;
      touch();
      setBlocks((prev) => prev.filter((b) => b.id !== id));
      setOpen(null);
      island.show({
        title: t('ui.editor.blockRemoved'),
        tone: 'neutral',
        icon: Trash2,
        onUndo: () => setBlocks((prev) => [...prev.slice(0, i), removed, ...prev.slice(i)]),
      });
    },
    [touch, island, t],
  );
  const toggleOpen = useCallback((id: string) => setOpen((o) => (o === id ? null : id)), []);

  const save = () => {
    const saved = saveWorkout({
      id: existing?.id,
      name: nameRef.current.trim() || t('ui.editor.defaultName'),
      category,
      notes: notesRef.current.trim() || null,
      isFavorite: existing?.isFavorite,
      overrides: customize ? overrides : null,
      blocks: blocks.map((b) => ({
        name: b.name,
        blockMode: b.blockMode,
        prepDurationMs: b.prepDurationMs,
        workDurationMs: b.workDurationMs,
        restDurationMs: b.blockMode === 'CONTINUOUS' ? 0 : b.restDurationMs,
        setsCount: b.blockMode === 'CONTINUOUS' ? 1 : b.setsCount,
        cyclesCount: b.blockMode === 'CONTINUOUS' ? 1 : b.cyclesCount,
        cycleRestDurationMs: b.blockMode === 'CONTINUOUS' ? 0 : b.cycleRestDurationMs,
        blockRestDurationMs: b.blockRestDurationMs,
        exercises: b.exercises,
        overrides: b.overrides,
      })),
    });
    island.show({ title: t('ui.editor.saved'), tone: 'success' });
    router.replace(`/workouts/${saved.id}`);
  };
  const cancel = () => (dirty ? setConfirmDiscard(true) : router.back());

  const tri = (v: boolean | null | undefined): Tri => (v == null ? 'global' : v ? 'on' : 'off');
  const fromTri = (v: Tri) => (v === 'global' ? null : v === 'on');
  const setO = (patch: StyleBehaviorOverrides) => {
    touch();
    setOverrides((o) => ({ ...o, ...patch }));
  };
  const triOptions = [
    { value: 'global' as Tri, label: t('ui.editor.global') },
    { value: 'on' as Tri, label: t('ui.editor.yes') },
    { value: 'off' as Tri, label: t('ui.editor.no') },
  ];

  return (
    <>
      <Screen testID="workout-editor-screen" scrollProps={{ keyboardDismissMode: 'on-drag' }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            paddingTop: 6,
            paddingBottom: 12,
            minHeight: 48,
          }}
        >
          <Button label={t('common.cancel')} kind="plain" onPress={cancel} style={{ paddingHorizontal: 4 }} />
          <Txt variant="headline" style={{ flex: 1, textAlign: 'center' }}>
            {existing ? t('ui.editor.editTitle') : t('ui.editor.newTitle')}
          </Txt>
          <Button label={t('common.save')} kind="plain" onPress={save} testID="save-workout-btn" style={{ paddingHorizontal: 4 }} />
        </View>

        <DraftInput
          testID="workout-name-input"
          initial={existing?.name ?? ''}
          onCommit={commitName}
          placeholder={t('workouts.editor.nameLabel')}
          placeholderTextColor={c.text3}
          accessibilityLabel={t('workouts.editor.nameLabel')}
          style={{
            fontSize: font.title3,
            fontWeight: '600',
            color: c.text,
            height: 40,
            padding: 0,
          }}
          maxLength={80}
        />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginHorizontal: -18, marginTop: 6 }}
          contentContainerStyle={{ paddingHorizontal: 18, gap: 6 }}
        >
          {CATEGORIES.map((cat) => (
            <Chip
              key={cat}
              label={t(`workouts.categories.${cat}`)}
              selected={category === cat}
              onPress={() => {
                setCategory(cat);
                touch();
              }}
            />
          ))}
        </ScrollView>

        <View
          style={{
            marginTop: 18,
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'baseline',
          }}
        >
          <Txt variant="callout" tone="secondary">
            {t('ui.editor.estimated')}
          </Txt>
          <Txt variant="title3" num>
            {f.mmss(total / 1000)}
          </Txt>
        </View>
        <Timeline blocks={blocks} legend style={{ marginTop: 16 }} />

        <Section title={t('ui.editor.blocks')}>
          <Group>
            {blocks.map((b, i) => (
              <BlockEditor
                key={b.id}
                block={b}
                index={i}
                count={blocks.length}
                isOpen={open === b.id}
                onToggle={toggleOpen}
                onUpdate={updateBlock}
                onMove={moveBlock}
                onDuplicate={dupBlock}
                onRemove={removeBlock}
              />
            ))}
          </Group>
          <Button
            label={t('ui.editor.addBlock')}
            kind="tonal"
            icon={Plus}
            block
            onPress={() => setAddOpen(true)}
            testID="add-block-btn"
            style={{ marginTop: 10 }}
          />
        </Section>

        <Section title={t('ui.editor.behavior')}>
          <Group>
            <Row
              title={t('ui.editor.customize')}
              sub={customize ? t('ui.editor.customizeOn') : t('ui.editor.customizeOff')}
              right={
                <Toggle
                  value={customize}
                  label={t('ui.editor.customize')}
                  onChange={(v) => {
                    setCustomize(v);
                    touch();
                  }}
                />
              }
            />
            {customize ? (
              <GroupBlock style={{ gap: 14 }}>
                <View style={{ gap: 6 }}>
                  <Txt variant="footnote" tone="secondary">
                    {t('ui.editor.voice', {
                      global: settings.ttsEnabled ? t('ui.editor.on') : t('ui.editor.off'),
                    })}
                  </Txt>
                  <Segmented options={triOptions} value={tri(overrides.ttsEnabled)} onChange={(v) => setO({ ttsEnabled: fromTri(v) })} />
                </View>
                <View style={{ gap: 6 }}>
                  <Txt variant="footnote" tone="secondary">
                    {t('ui.editor.vibration', {
                      global: settings.vibrationEnabled ? t('ui.editor.on') : t('ui.editor.off'),
                    })}
                  </Txt>
                  <Segmented options={triOptions} value={tri(overrides.vibrationEnabled)} onChange={(v) => setO({ vibrationEnabled: fromTri(v) })} />
                </View>
                <View style={{ gap: 6 }}>
                  <Txt variant="footnote" tone="secondary">
                    {t('ui.editor.countdown', {
                      global: settings.countdownSeconds,
                    })}
                  </Txt>
                  <Segmented
                    options={[
                      { value: -1, label: t('ui.editor.global') },
                      ...[0, 3, 5, 10].map((s) => ({
                        value: s,
                        label: `${s}s`,
                      })),
                    ]}
                    value={overrides.countdownSeconds ?? -1}
                    onChange={(v) =>
                      setO({
                        countdownSeconds: v < 0 ? null : (v as 0 | 3 | 5 | 10),
                      })
                    }
                  />
                </View>
                <View style={{ gap: 6 }}>
                  <Txt variant="footnote" tone="secondary">
                    {t('ui.editor.blockEnd')}
                  </Txt>
                  <Segmented
                    options={[
                      { value: 'global', label: t('ui.editor.global') },
                      { value: 'AUTO', label: t('ui.editor.auto') },
                      { value: 'MANUAL_CONFIRM', label: t('ui.editor.manual') },
                    ]}
                    value={overrides.blockEndBehavior ?? 'global'}
                    onChange={(v) =>
                      setO({
                        blockEndBehavior: v === 'global' ? null : (v as 'AUTO' | 'MANUAL_CONFIRM'),
                      })
                    }
                  />
                </View>
              </GroupBlock>
            ) : null}
          </Group>
        </Section>

        <Section title={t('workouts.editor.notesLabel')}>
          <DraftInput
            initial={existing?.notes ?? ''}
            onCommit={commitNotes}
            multiline
            placeholder={t('workouts.editor.notesLabel')}
            placeholderTextColor={c.text3}
            accessibilityLabel={t('workouts.editor.notesLabel')}
            style={{
              minHeight: 80,
              borderRadius: radius.l,
              backgroundColor: c.surface,
              color: c.text,
              padding: 14,
              fontSize: font.callout,
              textAlignVertical: 'top',
            }}
          />
        </Section>
        <View style={{ height: 20 }} />
      </Screen>
      <Sheet visible={addOpen} onClose={() => setAddOpen(false)} title={t('ui.editor.addBlockTitle')}>
        <Group>
          {(['CONTINUOUS', 'INTERVAL', 'CIRCUIT'] as BlockMode[]).map((m) => (
            <Row
              key={m}
              tile={{ icon: MODE_ICON[m], bg: c.accentSoft, fg: c.accent }}
              title={t(`ui.workouts.mode.${m}`)}
              sub={t(`ui.editor.modeDesc.${m}`)}
              chevron
              onPress={() => {
                setAddOpen(false);
                addBlock(m);
              }}
              testID={`add-block-${m}`}
            />
          ))}
        </Group>
      </Sheet>
      <ConfirmSheet
        visible={confirmDiscard}
        onClose={() => setConfirmDiscard(false)}
        icon={Pencil}
        tone="danger"
        title={t('ui.editor.discardTitle')}
        body={t('ui.editor.discardBody')}
        confirmLabel={t('ui.editor.discard')}
        cancelLabel={t('ui.editor.keepEditing')}
        onConfirm={() => router.back()}
      />
    </>
  );
}

/**
 * One block of the editor (collapsed header + expanded fields). Memoized: editing one block, or typing the
 * workout name, does not re-render the other blocks. Rows get an explicit `_index` because a component that
 * returns several rows is not unwrapped by `Group` (the head receives the real one).
 */
const BlockEditor = memo(function BlockEditor({
  block: b,
  index: i,
  count,
  isOpen,
  onToggle,
  onUpdate,
  onMove,
  onDuplicate,
  onRemove,
  _index,
}: {
  block: WorkoutBlock;
  index: number;
  count: number;
  isOpen: boolean;
  onToggle: (id: string) => void;
  onUpdate: (id: string, patch: Partial<WorkoutBlock>) => void;
  onMove: (id: string, d: -1 | 1) => void;
  onDuplicate: (id: string) => void;
  onRemove: (id: string) => void;
  _index?: number;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const c = tokens.c;
  const f = useFormat();
  const summary = useBlockSummary();

  const [moreOpen, setMoreOpen] = useState(false);
  const interval = b.blockMode !== 'CONTINUOUS';
  const isLast = i === count - 1;

  // Secondary options: same steppers as before, as rows inside "More options".
  const msStep = (key: keyof WorkoutBlock, label: string, stepS: number, minS = 0, sub?: string) => (
    <Row
      _index={1}
      title={label}
      sub={sub}
      right={
        <Stepper
          value={(b[key] as number) / 1000}
          step={stepS}
          min={minS}
          max={5940}
          onChange={(v) => onUpdate(b.id, { [key]: v * 1000 } as Partial<WorkoutBlock>)}
          format={f.mmss}
          label={label}
          entry={{ kind: 'duration' }}
        />
      }
    />
  );
  // Main values (the numbers that define the block): one line each, label on the left and the stepper pill on the right.
  const mainLine = (label: string, stepper: React.ReactNode) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Txt variant="body" style={{ flex: 1, minWidth: 0 }}>
        {label}
      </Txt>
      {stepper}
    </View>
  );
  const msTile = (key: 'workDurationMs' | 'restDurationMs', label: string, stepS: number, minS: number) =>
    mainLine(
      label,
      <Stepper
        value={b[key] / 1000}
        step={stepS}
        min={minS}
        max={5940}
        onChange={(v) => onUpdate(b.id, { [key]: v * 1000 })}
        format={f.mmss}
        label={label}
        entry={{ kind: 'duration' }}
      />,
    );
  const setExercise = (k: number, ex: WorkoutBlockExercise, v: string) => {
    const next = [...b.exercises];
    next[k] = { ...ex, exerciseName: v };
    onUpdate(b.id, { exercises: next });
  };
  const moreSummary = [
    `${t('ui.workouts.phase.prep')} ${f.mmss(b.prepDurationMs / 1000)}`,
    interval ? t('ui.workouts.cycles', { count: b.cyclesCount }) : null,
    !isLast ? `${t('ui.workouts.phase.transition')} ${f.mmss(b.blockRestDurationMs / 1000)}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <>
      <Row
        _index={_index}
        titleNode={<Txt variant="bodyMedium">{`${i + 1}. ${b.name}`}</Txt>}
        sub={summary(b)}
        value={f.mmss(calculateBlocksTotalDurationMs([b]) / 1000)}
        right={
          <View style={{ transform: [{ rotate: isOpen ? '90deg' : '0deg' }] }}>
            <ChevronRight size={18} color={c.text3} strokeWidth={2} />
          </View>
        }
        onPress={() => onToggle(b.id)}
        accessibilityLabel={`${i + 1}. ${b.name}`}
      />
      {isOpen ? (
        <>
          <GroupBlock _index={1} style={{ gap: 12 }}>
            <Field label={t('workouts.editor.blockName')} value={b.name} onChangeText={(v) => onUpdate(b.id, { name: v })} style={{ marginBottom: 0 }} />
            <View style={{ gap: 6 }}>
              <Segmented
                options={(['CONTINUOUS', 'INTERVAL', 'CIRCUIT'] as BlockMode[]).map((m) => ({ value: m, label: t(`ui.workouts.mode.${m}`) }))}
                value={b.blockMode}
                onChange={(m) => onUpdate(b.id, { blockMode: m })}
              />
              <Txt variant="footnote" tone="secondary" oneLine={false}>
                {t(`ui.editor.modeDesc.${b.blockMode}`)}
              </Txt>
            </View>
          </GroupBlock>

          <GroupBlock _index={1} style={{ gap: 10 }}>
            <View style={{ gap: 10 }}>
              {msTile('workDurationMs', interval ? t('ui.workouts.phase.work') : t('ui.quick.duration'), interval ? 5 : 60, 5)}
              {interval ? msTile('restDurationMs', t('ui.workouts.phase.rest'), 5, 0) : null}
              {interval
                ? mainLine(
                    t('ui.quick.sets'),
                    <Stepper
                      value={b.setsCount}
                      min={1}
                      max={99}
                      onChange={(v) => onUpdate(b.id, { setsCount: v })}
                      label={t('ui.quick.sets')}
                      entry={{ kind: 'integer' }}
                    />,
                  )
                : null}
            </View>
            {interval ? (
              // How the block's total comes out of the three numbers above.
              <Txt variant="footnote" tone="secondary" num style={{ textAlign: 'center' }}>
                {`${b.setsCount} × (${f.mmss(b.workDurationMs / 1000)} + ${f.mmss(b.restDurationMs / 1000)})${b.cyclesCount > 1 ? ` × ${b.cyclesCount}` : ''} · ${f.mmss(calculateBlocksTotalDurationMs([b]) / 1000)}`}
              </Txt>
            ) : null}
          </GroupBlock>

          {b.blockMode === 'CIRCUIT' ? (
            <GroupBlock _index={1} style={{ paddingVertical: 10 }}>
              <Txt variant="footnote" tone="secondary" style={{ marginBottom: 6 }}>
                {t('ui.editor.exercises')}
              </Txt>
              {b.exercises.map((ex, k) => (
                <ExerciseNameRow
                  key={ex.id}
                  index={k}
                  name={ex.exerciseName}
                  label={t('workouts.editor.exercisePlaceholder', { index: k + 1 })}
                  onChange={(v) => setExercise(k, ex, v)}
                />
              ))}
            </GroupBlock>
          ) : null}

          <GroupBlock _index={1} style={{ paddingVertical: 0, paddingHorizontal: 0 }}>
            <Pressable
              onPress={() => setMoreOpen((v) => !v)}
              accessibilityRole="button"
              accessibilityState={{ expanded: moreOpen }}
              accessibilityLabel={`${t('ui.editor.moreOptions')}: ${moreSummary}`}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, opacity: pressed ? 0.6 : 1 })}
            >
              <SlidersHorizontal size={17} color={c.text2} strokeWidth={2} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt variant="callout">{t('ui.editor.moreOptions')}</Txt>
                {!moreOpen ? (
                  <Txt variant="footnote" tone="secondary">
                    {moreSummary}
                  </Txt>
                ) : null}
              </View>
              {moreOpen ? <ChevronUp size={18} color={c.text3} strokeWidth={2} /> : <ChevronDown size={18} color={c.text3} strokeWidth={2} />}
            </Pressable>
          </GroupBlock>
          {moreOpen ? (
            <>
              {msStep('prepDurationMs', t('ui.workouts.phase.prep'), 5)}
              {interval ? (
                <Row
                  _index={1}
                  title={t('ui.editor.cycles')}
                  sub={t('ui.editor.cyclesHint')}
                  right={
                    <Stepper
                      value={b.cyclesCount}
                      min={1}
                      max={99}
                      onChange={(v) => onUpdate(b.id, { cyclesCount: v })}
                      label={t('ui.editor.cycles')}
                      entry={{ kind: 'integer' }}
                    />
                  }
                />
              ) : null}
              {interval && b.cyclesCount > 1 ? msStep('cycleRestDurationMs', t('ui.workouts.phase.rest'), 15, 0, t('ui.editor.betweenCycles')) : null}
              {!isLast ? msStep('blockRestDurationMs', t('ui.workouts.phase.transition'), 15, 0, t('ui.editor.toNextBlock')) : null}
            </>
          ) : null}

          <GroupBlock _index={1} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10 }}>
            <View style={{ flexDirection: 'row', gap: 6, flex: 1 }}>
              {i > 0 ? <BlockAction icon={ChevronUp} label={t('workouts.editor.moveUp')} onPress={() => onMove(b.id, -1)} /> : null}
              {!isLast ? <BlockAction icon={ChevronDown} label={t('workouts.editor.moveDown')} onPress={() => onMove(b.id, 1)} /> : null}
            </View>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <BlockAction icon={Copy} label={t('common.duplicate')} showLabel onPress={() => onDuplicate(b.id)} />
              {count > 1 ? <BlockAction icon={Trash2} label={t('ui.editor.remove')} showLabel danger onPress={() => onRemove(b.id)} /> : null}
            </View>
          </GroupBlock>
        </>
      ) : null}
    </>
  );
});

