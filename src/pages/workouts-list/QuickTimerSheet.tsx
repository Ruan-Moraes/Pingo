import { Play, RotateCcw } from '@/shared/ui/icons';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { useTheme } from '@/shared/theme/ThemeContext';
import { Button, Sheet, Stepper, Txt } from '@/shared/ui/kit';
import { QUICK_DEFAULTS, quickMmss, quickTotal, type QuickConfig } from './quickTimers';
import { segmentsOf, usePhaseColors } from './timeline';

type Field = { key: 'prep' | 'work' | 'rest' | 'sets'; label: string; step: number; phase: 'prep' | 'work' | 'rest' | null };

/**
 * Quick timer sheet: total + timeline preview, parameters as phase-colored cards with − / +,
 * "Padrão" reset when changed, and Start already showing the duration (prototype `SHEETS.quick`).
 */
export function QuickTimerSheet({
  initial,
  onClose,
  onStart,
}: {
  initial: QuickConfig | null;
  onClose: () => void;
  onStart: (q: QuickConfig) => void;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const c = tokens.c;
  const colors = usePhaseColors();
  const [q, setQ] = useState<QuickConfig | null>(initial);
  const [prevInitial, setPrevInitial] = useState(initial);
  if (initial !== prevInitial) {
    setPrevInitial(initial);
    setQ(initial);
  }

  if (!q) return <Sheet visible={false} onClose={onClose}>{null}</Sheet>;
  const def = QUICK_DEFAULTS.find((d) => d.mode === q.mode)!;
  const changed = (['prep', 'work', 'rest', 'sets'] as const).some((k) => q[k] !== def[k]);
  const total = quickTotal(q);
  const fields: Field[] = [{ key: 'prep', label: t('ui.workouts.phase.prep'), step: 5, phase: 'prep' }];
  if (q.mode !== 'STOPWATCH')
    fields.push({ key: 'work', label: q.mode === 'AMRAP' ? t('ui.quick.duration') : t('ui.workouts.phase.work'), step: q.mode === 'AMRAP' ? 60 : 5, phase: 'work' });
  if (q.mode === 'INTERVAL' || q.mode === 'TABATA') fields.push({ key: 'rest', label: t('ui.workouts.phase.rest'), step: 5, phase: 'rest' });
  if (q.mode !== 'AMRAP' && q.mode !== 'STOPWATCH') fields.push({ key: 'sets', label: t('ui.quick.sets'), step: 1, phase: null });
  const blocks = [
    {
      blockMode: q.sets > 1 ? ('INTERVAL' as const) : ('CONTINUOUS' as const),
      prepDurationMs: q.prep * 1000,
      workDurationMs: q.work * 1000,
      restDurationMs: q.rest * 1000,
      setsCount: q.sets,
      cyclesCount: 1,
      cycleRestDurationMs: 0,
      blockRestDurationMs: 0,
    },
  ];

  return (
    <Sheet
      visible={!!initial}
      onClose={onClose}
      testID="quick-timer-sheet"
      footer={
        <Button
          label={total != null ? `${t('ui.today.start')} · ${quickMmss(total)}` : t('ui.today.start')}
          icon={Play}
          block
          onPress={() => onStart(q)}
          testID="quick-timer-start"
        />
      }
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt variant="title3">{t(`ui.quick.modes.${q.mode}`)}</Txt>
          <Txt variant="footnote" tone="secondary" style={{ marginTop: 2 }}>
            {t(`ui.quick.desc.${q.mode}`)}
          </Txt>
        </View>
        {changed ? (
          <Pressable
            onPress={() => setQ({ ...def })}
            accessibilityRole="button"
            style={{ flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, paddingVertical: 7, paddingHorizontal: 13, backgroundColor: c.canvas }}
          >
            <RotateCcw size={14} color={c.text} strokeWidth={2} />
            <Txt variant="callout" style={{ fontWeight: '500' }}>
              {t('ui.quick.default')}
            </Txt>
          </Pressable>
        ) : (
          <View style={{ borderRadius: 999, paddingVertical: 7, paddingHorizontal: 13, backgroundColor: c.canvas }}>
            <Txt variant="callout" tone="tertiary" style={{ fontWeight: '500' }}>
              {t('ui.quick.lastUsed')}
            </Txt>
          </View>
        )}
      </View>

      <View style={{ marginTop: 16, marginBottom: 14 }}>
        {total != null ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
              <Txt num style={{ fontSize: 34, fontWeight: '700', letterSpacing: -1 }}>
                {quickMmss(total)}
              </Txt>
              <Txt variant="footnote" tone="secondary">
                {t('ui.quick.totalDuration')}
              </Txt>
            </View>
            <View style={{ flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', gap: 1, marginTop: 8 }}>
              {segmentsOf(blocks).map(([p, d], i) => (
                <View key={i} style={{ flex: Math.max(d, 0.5), backgroundColor: colors[p] }} />
              ))}
            </View>
          </>
        ) : (
          <Txt variant="callout" tone="secondary">
            {t('ui.quick.countsUp')}
          </Txt>
        )}
      </View>

      <View style={{ gap: 10 }}>
        {fields.map((fd) => (
          <View key={fd.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              {fd.phase ? (
                <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: colors[fd.phase] }} />
              ) : (
                <RotateCcw size={12} color={c.text3} strokeWidth={2} />
              )}
              <Txt variant="body" style={{ flexShrink: 1 }}>
                {fd.label}
              </Txt>
            </View>
            <Stepper
              value={q[fd.key]}
              step={fd.step}
              min={fd.key === 'sets' ? 1 : 0}
              max={fd.key === 'sets' ? 99 : 5940}
              format={fd.key === 'sets' ? (v) => `${v}×` : quickMmss}
              label={fd.label}
              entry={fd.key === 'sets' ? { kind: 'integer' } : { kind: 'duration' }}
              onChange={(v) => setQ({ ...q, [fd.key]: v })}
            />
          </View>
        ))}
      </View>
    </Sheet>
  );
}
