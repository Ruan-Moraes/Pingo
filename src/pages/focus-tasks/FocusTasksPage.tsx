import { useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable } from 'react-native';
import { useShallow } from 'zustand/react/shallow';
import { useFocusStore } from '@/app/store/useFocusStore';
import { getFocusTasks, type FocusTask } from '@/entities/focus';
import { readAt } from '@/shared/lib/readAt';
import { useTheme } from '@/shared/theme/ThemeContext';
import { Circle, CircleCheck, ListChecks, Plus } from '@/shared/ui/icons';
import { EmptyState, Group, Header, IconButton, Row, Screen, Section, Txt } from '@/shared/ui/kit';
import { TaskDot } from '@/pages/focus-timer/TaskDot';
import { TaskEditorSheet } from './TaskEditorSheet';

/** All tasks: open ones (tap to edit, circle to complete), then the last completed ones. */
export function FocusTasksPage() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const c = tokens.c;
  const params = useLocalSearchParams<{ new?: string }>();
  const { revision, selectedTaskId, setTaskDone } = useFocusStore(
    useShallow((s) => ({ revision: s.revision, selectedTaskId: s.selectedTaskId, setTaskDone: s.setTaskDone })),
  );
  const all = useMemo(() => readAt(revision, () => getFocusTasks({ includeDone: true })), [revision]);
  const open = all.filter((x) => !x.isDone);
  const done = all.filter((x) => x.isDone);
  const [editing, setEditing] = useState<FocusTask | null>(null);
  // Opened with `?new=1` (from the timer or Today): start on the new-task sheet.
  const [editorOpen, setEditorOpen] = useState(params.new === '1');

  const edit = (task: FocusTask | null) => {
    setEditing(task);
    setEditorOpen(true);
  };

  const check = (task: FocusTask) => (
    <Pressable
      onPress={() => setTaskDone(task.id, !task.isDone)}
      hitSlop={10}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: task.isDone }}
      accessibilityLabel={task.isDone ? t('ui.focus.tasks.reopen') : t('ui.focus.tasks.markDone')}
    >
      {task.isDone ? <CircleCheck size={24} color={c.success} strokeWidth={2} /> : <Circle size={24} color={c.text3} strokeWidth={2} />}
    </Pressable>
  );

  return (
    <Screen testID="focus-tasks-screen">
      <Header
        title={t('ui.focus.tasks.title')}
        back
        right={<IconButton icon={Plus} label={t('ui.focus.tasks.add')} accent onPress={() => edit(null)} testID="focus-task-add" />}
      />
      {all.length === 0 ? (
        <EmptyState icon={ListChecks} title={t('ui.focus.tasks.emptyTitle')} body={t('ui.focus.tasks.emptyBody')} />
      ) : null}
      {open.length > 0 ? (
        <Section title={t('ui.focus.tasks.openSection')} first>
          <Group>
            {open.map((task) => (
              <Row
                key={task.id}
                titleNode={<TaskDot task={task} />}
                sub={task.id === selectedTaskId ? t('ui.focus.tasks.current') : undefined}
                value={t('ui.focus.tasks.progress', { done: task.completedPomodoros, est: task.estimatedPomodoros })}
                accessibilityLabel={`${task.title}, ${t('ui.focus.tasks.progressA11y', { done: task.completedPomodoros, est: task.estimatedPomodoros })}`}
                right={check(task)}
                onPress={() => edit(task)}
              />
            ))}
          </Group>
        </Section>
      ) : null}
      {done.length > 0 ? (
        <Section title={t('ui.focus.tasks.doneSection')}>
          <Group>
            {done.map((task) => (
              <Row
                key={task.id}
                titleNode={<TaskDot task={task} strike />}
                value={t('ui.focus.tasks.progress', { done: task.completedPomodoros, est: task.estimatedPomodoros })}
                right={check(task)}
                onPress={() => edit(task)}
              />
            ))}
          </Group>
        </Section>
      ) : null}
      {all.length > 0 ? (
        <Txt variant="caption" tone="tertiary" oneLine={false} style={{ marginTop: 14, marginHorizontal: 4 }}>
          {t('ui.focus.tasks.emptyBody')}
        </Txt>
      ) : null}
      <TaskEditorSheet visible={editorOpen} task={editing} onClose={() => setEditorOpen(false)} />
    </Screen>
  );
}
