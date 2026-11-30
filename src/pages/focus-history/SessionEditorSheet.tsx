import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { useShallow } from 'zustand/react/shallow';
import { useFocusStore } from '@/app/store/useFocusStore';
import { useHydroTempoStore } from '@/app/store/useHydroTempoStore';
import type { FocusSession } from '@/entities/focus';
import { formatDate } from '@/shared/lib/dateFormat';
import { addDaysToDateKey, formatMinutesOfDay, fromCalendarDateKey } from '@/shared/lib/logicalDate';
import { useTheme } from '@/shared/theme/ThemeContext';
import { Trash2 } from '@/shared/ui/icons';
import { Button, Chip, ConfirmSheet, Sheet, Stepper, Txt } from '@/shared/ui/kit';

const label = (text: string) => (
  <Txt variant="footnote" tone="secondary" style={{ fontWeight: '500', marginBottom: 8, marginTop: 14 }}>
    {text}
  </Txt>
);

/**
 * Edits a recorded focus session (duration, task) or adds one the user forgot to time. Kept to a few
 * steppers and chips: day, start time, duration, task.
 */
export function SessionEditorSheet({ visible, session, onClose }: { visible: boolean; session: FocusSession | null; onClose: () => void }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const c = tokens.c;
  const locale = useHydroTempoStore((s) => s.effectiveLocale);
  const today = useHydroTempoStore((s) => s.todayLogicalDate);
  const { tasks, addManualSession, editSession, removeSession, workMin } = useFocusStore(useShallow((s) => ({
    tasks: s.tasks,
    addManualSession: s.addManualSession,
    editSession: s.editSession,
    removeSession: s.removeSession,
    workMin: s.settings.workMin,
  })));
  const [dayOffset, setDayOffset] = useState(0);
  const [startMin, setStartMin] = useState(9 * 60);
  const [durationMin, setDurationMin] = useState(25);
  const [taskId, setTaskId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Resets the form each time the sheet opens (state adjusted during render, not in an effect).
  const [openedFor, setOpenedFor] = useState<string | null>(null);
  const openKey = visible ? (session?.id ?? 'new') : null;
  if (openKey !== openedFor) {
    setOpenedFor(openKey);
    if (openKey && session) {
      setDurationMin(Math.max(1, Math.round(session.actualMs / 60_000)));
      setTaskId(session.taskId);
    } else if (openKey) {
      const now = new Date();
      setDayOffset(0);
      setDurationMin(workMin);
      setStartMin(Math.max(0, Math.floor((now.getHours() * 60 + now.getMinutes() - workMin) / 5) * 5));
      setTaskId(null);
    }
  }

  const save = () => {
    if (session) {
      editSession(session.id, { actualMs: durationMin * 60_000, taskId });
    } else {
      const dayKey = addDaysToDateKey(today, -dayOffset);
      const d = fromCalendarDateKey(dayKey);
      d.setHours(Math.floor(startMin / 60), startMin % 60, 0, 0);
      addManualSession({ logicalDate: dayKey, startedAt: d, durationMin, taskId });
    }
    onClose();
  };

  const dayChips = Array.from({ length: 7 }, (_, i) => {
    const key = addDaysToDateKey(today, -i);
    return { i, text: i === 0 ? t('ui.focus.today.title') : formatDate(fromCalendarDateKey(key), locale, { weekday: 'short', day: 'numeric' }) };
  });

  return (
    <>
      <Sheet
        visible={visible}
        onClose={onClose}
        title={session ? t('ui.focus.history.edit') : t('ui.focus.history.addTitle')}
        testID="focus-session-editor"
        footer={
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {session ? <Button kind="danger" icon={Trash2} label={t('ui.focus.history.delete')} onPress={() => setConfirmDelete(true)} /> : null}
            <Button label={t('ui.focus.history.save')} block style={{ flex: 1 }} color={c.focus} onPress={save} testID="focus-session-save" />
          </View>
        }
      >
        {!session ? (
          <>
            {label(t('ui.focus.history.day'))}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {dayChips.map((d) => (
                <Chip key={d.i} label={d.text} selected={d.i === dayOffset} onPress={() => setDayOffset(d.i)} />
              ))}
            </ScrollView>
            {label(t('ui.focus.history.time'))}
            <Stepper
              label={t('ui.focus.history.time')}
              value={startMin}
              step={5}
              min={0}
              max={1435}
              format={(v) => formatMinutesOfDay(v, locale)}
              entry={{ kind: 'clock' }}
              fill
              onChange={setStartMin}
            />
          </>
        ) : null}
        {label(t('ui.focus.history.duration'))}
        <Stepper
          label={t('ui.focus.history.duration')}
          value={durationMin}
          step={5}
          min={5}
          max={180}
          format={(v) => t('ui.focus.settings.minutes', { count: v })}
          onChange={setDurationMin}
          entry={{ kind: 'integer', suffix: 'min' }}
          fill
          testID="focus-session-duration"
        />
        {label(t('ui.focus.history.task'))}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Chip label={t('ui.focus.noTask')} selected={taskId === null} onPress={() => setTaskId(null)} />
          {tasks.map((x) => (
            <Chip key={x.id} label={x.title} selected={taskId === x.id} onPress={() => setTaskId(x.id)} />
          ))}
        </View>
      </Sheet>
      <ConfirmSheet
        visible={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        icon={Trash2}
        tone="danger"
        title={t('ui.focus.history.delete')}
        body={t('ui.focus.history.deleteBody')}
        confirmLabel={t('ui.focus.history.delete')}
        onConfirm={() => {
          if (session) removeSession(session.id);
          setConfirmDelete(false);
          onClose();
        }}
      />
    </>
  );
}
