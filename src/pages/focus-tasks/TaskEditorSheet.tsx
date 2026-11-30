import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { useFocusStore } from '@/app/store/useFocusStore';
import { FOCUS_TASK_COLORS, MAX_TASK_ESTIMATE, type FocusTask } from '@/entities/focus';
import { useFormat } from '@/shared/lib/useFormat';
import { radius } from '@/shared/theme/scale';
import { useTheme } from '@/shared/theme/ThemeContext';
import { Check, Trash2 } from '@/shared/ui/icons';
import { Button, ConfirmSheet, Field, Sheet, Stepper, Txt } from '@/shared/ui/kit';

/** Create or edit a task: name, color and how many focus sessions it should take. */
export function TaskEditorSheet({ visible, task, onClose }: { visible: boolean; task: FocusTask | null; onClose: () => void }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const c = tokens.c;
  const saveTask = useFocusStore((s) => s.saveTask);
  const removeTask = useFocusStore((s) => s.removeTask);
  const workMin = useFocusStore((s) => s.settings.workMin);
  const f = useFormat();
  const [title, setTitle] = useState('');
  const [color, setColor] = useState<string>(FOCUS_TASK_COLORS[0]);
  const [estimate, setEstimate] = useState(2);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Resets the form each time the sheet opens (state adjusted during render, not in an effect).
  const [openedFor, setOpenedFor] = useState<string | null>(null);
  const openKey = visible ? (task?.id ?? 'new') : null;
  if (openKey !== openedFor) {
    setOpenedFor(openKey);
    if (openKey) {
      setTitle(task?.title ?? '');
      setColor(task?.colorHex ?? FOCUS_TASK_COLORS[0]);
      setEstimate(task?.estimatedPomodoros ?? 2);
    }
  }

  const canSave = title.trim().length > 0;
  const save = () => {
    if (!canSave) return;
    saveTask({ id: task?.id, title, colorHex: color, estimatedPomodoros: estimate });
    onClose();
  };

  return (
    <>
      <Sheet
        visible={visible}
        onClose={onClose}
        title={task ? t('ui.focus.tasks.edit') : t('ui.focus.tasks.add')}
        testID="focus-task-editor"
        footer={
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {task ? (
              <Button kind="danger" icon={Trash2} label={t('ui.focus.tasks.delete')} onPress={() => setConfirmDelete(true)} />
            ) : null}
            <Button label={t('ui.focus.tasks.save')} block style={{ flex: 1 }} disabled={!canSave} color={c.focus} onPress={save} testID="focus-task-save" />
          </View>
        }
      >
        <Field
          label={t('ui.focus.tasks.name')}
          placeholder={t('ui.focus.tasks.namePlaceholder')}
          value={title}
          onChangeText={setTitle}
          maxLength={80}
          autoFocus={!task}
          returnKeyType="done"
          onSubmitEditing={save}
          testID="focus-task-name"
        />
        <Txt variant="footnote" tone="secondary" style={{ fontWeight: '500', marginBottom: 8 }}>
          {t('ui.focus.tasks.color')}
        </Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 16 }} accessibilityRole="radiogroup">
          {FOCUS_TASK_COLORS.map((hex) => {
            const on = hex === color;
            return (
              <Pressable
                key={hex}
                onPress={() => setColor(hex)}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={hex}
                hitSlop={4}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 17,
                  backgroundColor: hex,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderWidth: on ? 3 : 0,
                  borderColor: c.text,
                }}
              >
                {on ? <Check size={16} color="#FFFFFF" strokeWidth={3} /> : null}
              </Pressable>
            );
          })}
        </View>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            paddingVertical: 12,
            paddingLeft: 14,
            paddingRight: 10,
            borderRadius: radius.l,
            backgroundColor: c.canvas,
          }}
        >
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt variant="callout" style={{ fontWeight: '600' }}>
              {t('ui.focus.tasks.estimate')}
            </Txt>
            <Txt variant="footnote" tone="secondary" num>
              {t('ui.focus.tasks.estimateSub', { time: f.human(estimate * workMin * 60) })}
            </Txt>
          </View>
          <Stepper
            label={t('ui.focus.tasks.estimate')}
            value={estimate}
            min={1}
            max={MAX_TASK_ESTIMATE}
            onChange={setEstimate}
            entry={{ kind: 'integer' }}
            testID="focus-task-estimate"
          />
        </View>
      </Sheet>
      <ConfirmSheet
        visible={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        icon={Trash2}
        tone="danger"
        title={t('ui.focus.tasks.delete')}
        body={t('ui.focus.tasks.deleteBody')}
        confirmLabel={t('ui.focus.tasks.delete')}
        onConfirm={() => {
          if (task) removeTask(task.id);
          setConfirmDelete(false);
          onClose();
        }}
      />
    </>
  );
}
