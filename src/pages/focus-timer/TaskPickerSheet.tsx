import { router } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useShallow } from 'zustand/react/shallow';
import { useFocusStore } from '@/app/store/useFocusStore';
import { useTheme } from '@/shared/theme/ThemeContext';
import { Brain, ListChecks, Plus } from '@/shared/ui/icons';
import { Button, Group, Row, Sheet } from '@/shared/ui/kit';
import { TaskDot } from './TaskDot';

/** Picks what the next focus session is for: a task, or free focus. One tap and it closes. */
export function TaskPickerSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const c = tokens.c;
  const { tasks, selectedTaskId, selectTask } = useFocusStore(
    useShallow((s) => ({ tasks: s.tasks, selectedTaskId: s.selectedTaskId, selectTask: s.selectTask })),
  );
  const pick = (id: string | null) => {
    selectTask(id);
    onClose();
  };
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('ui.focus.chooseTask')}
      footer={
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button
            kind="tonal"
            icon={Plus}
            label={t('ui.focus.tasks.add')}
            block
            style={{ flex: 1 }}
            color={c.focus}
            onPress={() => {
              onClose();
              router.push({ pathname: '/focus/tasks', params: { new: '1' } });
            }}
          />
          <Button
            kind="neutral"
            icon={ListChecks}
            label={t('ui.focus.tasks.seeAll')}
            block
            style={{ flex: 1 }}
            onPress={() => {
              onClose();
              router.push('/focus/tasks');
            }}
          />
        </View>
      }
    >
      <Group>
        <Row
          icon={Brain}
          title={t('ui.focus.noTask')}
          selected={selectedTaskId === null}
          onPress={() => pick(null)}
          testID="focus-task-free"
        />
        {tasks.map((task) => (
          <Row
            key={task.id}
            titleNode={<TaskDot task={task} />}
            value={t('ui.focus.tasks.progress', { done: task.completedPomodoros, est: task.estimatedPomodoros })}
            selected={selectedTaskId === task.id}
            onPress={() => pick(task.id)}
          />
        ))}
      </Group>
    </Sheet>
  );
}
