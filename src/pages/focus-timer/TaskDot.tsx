import React from 'react';
import { View } from 'react-native';
import type { FocusTask } from '@/entities/focus';
import { Txt } from '@/shared/ui/kit';

/** A task's color dot and title, for rows and chips. */
export function TaskDot({ task, strike }: { task: Pick<FocusTask, 'title' | 'colorHex'>; strike?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 }}>
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: task.colorHex }} />
      <Txt variant="body" tone={strike ? 'tertiary' : 'primary'} style={[{ flexShrink: 1 }, strike ? { textDecorationLine: 'line-through' } : null]}>
        {task.title}
      </Txt>
    </View>
  );
}
