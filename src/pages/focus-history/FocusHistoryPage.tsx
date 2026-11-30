import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useFocusStore } from '@/app/store/useFocusStore';
import { useHydroTempoStore } from '@/app/store/useHydroTempoStore';
import { getFocusSessionsPage, type FocusSession } from '@/entities/focus';
import { formatDate } from '@/shared/lib/dateFormat';
import { fromCalendarDateKey } from '@/shared/lib/logicalDate';
import { readAt } from '@/shared/lib/readAt';
import { useFormat } from '@/shared/lib/useFormat';
import { useTheme } from '@/shared/theme/ThemeContext';
import { History, Plus } from '@/shared/ui/icons';
import { Button, EmptyState, Group, Header, IconButton, Pill, Row, Screen, Section } from '@/shared/ui/kit';
import { SessionEditorSheet } from './SessionEditorSheet';

const PAGE = 40;

/** Every focus session, newest first, grouped by day. Tap to fix one; "+" adds one done without the timer. */
export function FocusHistoryPage() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const c = tokens.c;
  const f = useFormat();
  const locale = useHydroTempoStore((s) => s.effectiveLocale);
  const revision = useFocusStore((s) => s.revision);
  const [pages, setPages] = useState(1);
  const [editing, setEditing] = useState<FocusSession | null>(null);
  const [open, setOpen] = useState(false);
  // Re-reads from the top whenever data changes, up to the pages already loaded.
  const items = useMemo(() => readAt(revision, () => getFocusSessionsPage({ limit: PAGE * pages })), [revision, pages]);

  const groups = useMemo(() => {
    const map = new Map<string, FocusSession[]>();
    for (const s of items) map.set(s.logicalDate, [...(map.get(s.logicalDate) ?? []), s]);
    return [...map.entries()];
  }, [items]);

  const edit = (s: FocusSession | null) => {
    setEditing(s);
    setOpen(true);
  };

  const tone = (s: FocusSession) =>
    s.status === 'COMPLETED' ? { bg: c.focusSoft, fg: c.focus } : { bg: c.dangerSoft, fg: c.danger };

  return (
    <Screen testID="focus-history-screen">
      <Header
        title={t('ui.focus.history.title')}
        back
        right={<IconButton icon={Plus} label={t('ui.focus.history.add')} accent onPress={() => edit(null)} testID="focus-session-add" />}
      />
      {items.length === 0 ? (
        <EmptyState
          icon={History}
          title={t('ui.focus.history.emptyTitle')}
          body={t('ui.focus.history.emptyBody')}
          action={<Button kind="tonal" color={c.focus} label={t('ui.focus.history.add')} icon={Plus} onPress={() => edit(null)} />}
        />
      ) : null}
      {groups.map(([day, list], gi) => {
        const total = Math.round(list.reduce((sum, s) => sum + s.actualMs, 0) / 60_000);
        return (
          <Section
            key={day}
            first={gi === 0}
            title={formatDate(fromCalendarDateKey(day), locale, { weekday: 'long', day: 'numeric', month: 'long' })}
            action={<Pill label={t('ui.focus.history.dayTotal', { count: total })} bg={c.sunken} fg={c.text2} />}
          >
            <Group>
              {list.map((s) => {
                const tn = tone(s);
                const sub = [
                  f.time(new Date(s.startedAt)),
                  t('ui.focus.statsPage.minutes', { count: Math.round(s.actualMs / 60_000) }),
                  s.interruptions > 0 ? t('ui.focus.history.interruptions', { count: s.interruptions }) : null,
                  s.source === 'MANUAL' ? t('ui.focus.history.manual') : null,
                ]
                  .filter(Boolean)
                  .join(' · ');
                return (
                  <Row
                    key={s.id}
                    title={s.taskTitleSnapshot ?? t('ui.focus.noTask')}
                    sub={sub}
                    right={<Pill label={t(`ui.focus.history.status.${s.status}`)} bg={tn.bg} fg={tn.fg} />}
                    onPress={() => edit(s)}
                  />
                );
              })}
            </Group>
          </Section>
        );
      })}
      {items.length >= PAGE * pages ? (
        <View style={{ marginTop: 16 }}>
          <Button kind="neutral" label={t('ui.focus.history.loadMore')} onPress={() => setPages((p) => p + 1)} />
        </View>
      ) : null}
      <SessionEditorSheet visible={open} session={editing} onClose={() => setOpen(false)} />
    </Screen>
  );
}
