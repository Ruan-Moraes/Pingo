import { Coffee, Droplet, X } from '@/shared/ui/icons';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useHydroTempoStore } from '@/app/store/useHydroTempoStore';
import { useShallow } from 'zustand/react/shallow';
import { getHydrationProgressForDate, type HydrationLog } from '@/entities/hydration-log';
import { useFormat } from '@/shared/lib/useFormat';
import { Button, Group, GroupBlock, IconButton, Row, Sheet, Stepper, Txt, useIsland } from '@/shared/ui/kit';
import { readAt } from '@/shared/lib/readAt';

/** A day's water entries: tap one to change the amount, X to remove. */
export function DayLogsSheet({ visible, dateKey, onClose }: { visible: boolean; dateKey: string; onClose: () => void }) {
  const { t } = useTranslation();
  const f = useFormat();
  const island = useIsland();
  const { dataRevision, removeHydrationEntry, editHydrationEntry } = useHydroTempoStore(
    useShallow((s) => ({
      dataRevision: s.dataRevision,
      removeHydrationEntry: s.removeHydrationEntry,
      editHydrationEntry: s.editHydrationEntry,
    })),
  );
  const [editing, setEditing] = useState<{ id: string; ml: number } | null>(null);
  const logs = useMemo(() => {
    return readAt(dataRevision, () => {
      return [...getHydrationProgressForDate(dateKey).logs].sort((a, b) => b.loggedAt.localeCompare(a.loggedAt));
    });
  }, [dateKey, dataRevision]);

  const rows: React.ReactElement[] = [];
  logs.forEach((l: HydrationLog) => {
    const time = f.time(new Date(l.loggedAt));
    rows.push(
      <Row
        key={l.id}
        icon={l.beverageType === 'COFFEE' ? Coffee : Droplet}
        titleNode={
          <Txt variant="bodyMedium" num>
            {f.vol(l.volumeMl)}{' '}
            <Txt variant="body" tone="secondary">
              · {t(`ui.bev.${l.beverageType}`)}
            </Txt>
          </Txt>
        }
        onPress={() => setEditing(editing?.id === l.id ? null : { id: l.id, ml: l.volumeMl })}
        right={
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Txt variant="callout" tone="secondary" num>
              {time}
            </Txt>
            <View style={{ marginRight: -10 }}>
              <IconButton
                icon={X}
                size={16}
                dim={44}
                label={t('ui.today.removeLog', { time })}
                onPress={() => {
                  removeHydrationEntry(l.id);
                  island.show({
                    title: t('ui.today.logRemoved'),
                    tone: 'neutral',
                    icon: X,
                  });
                }}
              />
            </View>
          </View>
        }
      />,
    );
    if (editing?.id === l.id) {
      rows.push(
        <GroupBlock
          key={`${l.id}-edit`}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          <Stepper
            value={editing.ml}
            step={50}
            min={50}
            max={3000}
            onChange={(ml) => setEditing({ id: l.id, ml })}
            format={f.vol}
            label={t('ui.history.amount')}
            entry={{ kind: 'volume', unit: f.unit }}
          />
          <Button
            label={t('common.save')}
            size="sm"
            onPress={() => {
              editHydrationEntry(l.id, {
                volumeMl: editing.ml,
                beverageType: l.beverageType,
              });
              setEditing(null);
              island.show({
                title: t('ui.history.entryUpdated'),
                tone: 'success',
              });
            }}
          />
        </GroupBlock>,
      );
    }
  });

  return (
    <Sheet visible={visible} onClose={onClose} title={t('ui.history.waterEntries', { count: logs.length })} description={t('ui.history.tapToEdit')}>
      {logs.length === 0 ? (
        <Txt variant="callout" tone="secondary" style={{ textAlign: 'center', paddingVertical: 18 }}>
          {t('ui.history.noEntries')}
        </Txt>
      ) : (
        <Group>{rows}</Group>
      )}
    </Sheet>
  );
}
