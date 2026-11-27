import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import type { WorkoutBlock } from '@/entities/workout';
import { useTheme } from '@/shared/theme/ThemeContext';
import { Txt } from '@/shared/ui/kit';

export type Phase = 'prep' | 'work' | 'rest' | 'transition';
type BlockLike = Pick<
  WorkoutBlock,
  'blockMode' | 'prepDurationMs' | 'workDurationMs' | 'restDurationMs' | 'setsCount' | 'cyclesCount' | 'cycleRestDurationMs' | 'blockRestDurationMs'
>;

/** Flattens blocks into colored segments (prototype `segs`). Durations in seconds. */
export function segmentsOf(blocks: BlockLike[]): [Phase, number][] {
  const seg: [Phase, number][] = [];
  blocks.forEach((b, bi) => {
    if (b.prepDurationMs) seg.push(['prep', b.prepDurationMs / 1000]);
    if (b.blockMode === 'CONTINUOUS') seg.push(['work', b.workDurationMs / 1000]);
    else
      for (let c = 0; c < b.cyclesCount; c++) {
        for (let s = 0; s < b.setsCount; s++) {
          seg.push(['work', b.workDurationMs / 1000]);
          if (s < b.setsCount - 1 && b.restDurationMs) seg.push(['rest', b.restDurationMs / 1000]);
        }
        if (c < b.cyclesCount - 1 && b.cycleRestDurationMs) seg.push(['rest', b.cycleRestDurationMs / 1000]);
      }
    if (bi < blocks.length - 1 && b.blockRestDurationMs) seg.push(['transition', b.blockRestDurationMs / 1000]);
  });
  return seg;
}

export function usePhaseColors() {
  const { tokens } = useTheme();
  return {
    prep: tokens.timer.prep.bg,
    work: tokens.timer.work.bg,
    rest: tokens.timer.rest.bg,
    transition: tokens.timer.transition.bg,
  } as Record<Phase, string>;
}

type TimelineProps = {
  blocks: BlockLike[];
  height?: number;
  maxWidth?: number;
  legend?: boolean;
  style?: object;
};

/** Only what the bar draws: renaming a block (or a new array with equal durations) must not redraw it. */
const timelineSig = (blocks: BlockLike[]) =>
  blocks
    .map((b) => [b.blockMode, b.prepDurationMs, b.workDurationMs, b.restDurationMs, b.setsCount, b.cyclesCount, b.cycleRestDurationMs, b.blockRestDurationMs].join(','))
    .join('|');

/** Segmented bar (up to 240 Views), memoized on the durations it draws. `legend` adds the phase legend under it. */
export const Timeline = React.memo(
  TimelineView,
  (a: TimelineProps, b: TimelineProps) =>
    a.height === b.height &&
    a.maxWidth === b.maxWidth &&
    a.legend === b.legend &&
    JSON.stringify(a.style) === JSON.stringify(b.style) &&
    timelineSig(a.blocks) === timelineSig(b.blocks),
);

function TimelineView({
  blocks,
  height = 10,
  maxWidth,
  legend,
  style,
}: TimelineProps) {
  const { t } = useTranslation();
  const colors = usePhaseColors();
  const seg = segmentsOf(blocks);
  // Merge very small segments visually by keeping flex proportional; cap count for performance.
  const shown = seg.length > 240 ? seg.slice(0, 240) : seg;
  return (
    <View style={style}>
      <View
        accessible
        accessibilityLabel={t('ui.workouts.timelineA11y')}
        style={{ flexDirection: 'row', height, borderRadius: height >= 8 ? 6 : 2, overflow: 'hidden', gap: 1, maxWidth }}
      >
        {shown.map(([p, d], i) => (
          <View key={i} style={{ flex: Math.max(d, 0.5), backgroundColor: colors[p] }} />
        ))}
      </View>
      {legend ? (
        <View style={{ flexDirection: 'row', gap: 12, flexWrap: 'wrap', marginTop: 6 }}>
          {(['prep', 'work', 'rest', 'transition'] as Phase[]).map((p) => (
            <View key={p} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: colors[p] }} />
              <Txt variant="caption" tone="secondary">
                {t(`ui.workouts.phase.${p}`)}
              </Txt>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** "Intervalado · 8 × 0:20 / 0:10 · 3 ciclos" */
export function useBlockSummary() {
  const { t } = useTranslation();
  const mmss = (ms: number) => {
    const s = Math.round(ms / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };
  return (b: BlockLike) =>
    b.blockMode === 'CONTINUOUS'
      ? `${t('ui.workouts.mode.CONTINUOUS')} · ${mmss(b.workDurationMs)}`
      : `${t(`ui.workouts.mode.${b.blockMode}`)} · ${b.setsCount} × ${mmss(b.workDurationMs)} / ${mmss(b.restDurationMs)}${
          b.cyclesCount > 1 ? ` · ${t('ui.workouts.cycles', { count: b.cyclesCount })}` : ''
        }`;
}
