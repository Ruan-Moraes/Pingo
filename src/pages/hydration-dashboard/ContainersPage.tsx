import { Bell, ChevronDown, ChevronUp, Plus, Trash2 } from '@/shared/ui/icons';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { useHydroTempoStore } from '@/app/store/useHydroTempoStore';
import { useShallow } from 'zustand/react/shallow';
import { canShowInNotifications, MAX_NOTIFICATION_CONTAINERS, type HydrationContainer } from '@/entities/hydration-log';
import { useFormat } from '@/shared/lib/useFormat';
import { radius } from '@/shared/theme/scale';
import { useTheme } from '@/shared/theme/ThemeContext';
import { ContainerVectorIcon } from '@/shared/ui/primitives';
import { Button, Field, Group, Header, IconButton, LinkButton, Row, Screen, Sheet, Stepper, Toggle, Txt, useIsland } from '@/shared/ui/kit';

const ICONS = ['glass', 'cup', 'mug', 'bottle', 'sport_bottle', 'jug'];

/** Containers: the order here is the order of the quick-log bar on Today. */
export function ContainersManagePage() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const c = tokens.c;
  const f = useFormat();
  const island = useIsland();
  const { containers, saveContainer, moveContainer, removeContainer } = useHydroTempoStore(
    useShallow((s) => ({
      containers: s.containers,
      saveContainer: s.saveContainer,
      moveContainer: s.moveContainer,
      removeContainer: s.removeContainer,
    })),
  );
  const [organize, setOrganize] = useState(false);
  const [edit, setEdit] = useState<null | {
    id?: string;
    name: string;
    ml: number;
    icon: string;
    workout: boolean;
    color: string;
    notify: boolean;
  }>(null);
  const notifyCount = containers.filter((ct) => ct.showInNotifications).length;

  const open = (ct?: HydrationContainer) =>
    setEdit(
      ct
        ? {
            id: ct.id,
            name: ct.name,
            ml: ct.capacityMl,
            icon: ct.iconKey,
            workout: ct.isWorkoutDefault,
            color: ct.colorHex,
            notify: ct.showInNotifications,
          }
        : {
            name: t('ui.containers.newName'),
            ml: 400,
            icon: 'bottle',
            workout: false,
            color: '#0E7C9A',
            // A new container joins the reminder buttons while there is room for it.
            notify: canShowInNotifications(containers, undefined),
          },
    );

  return (
    <>
      <Screen testID="containers-screen">
        <Header
          title={t('ui.settings.containers')}
          back
          right={
            <>
              {containers.length > 1 ? (
                <LinkButton label={organize ? t('common.done') : t('ui.workouts.organize')} onPress={() => setOrganize((v) => !v)} />
              ) : null}
              <IconButton icon={Plus} size={24} accent label={t('ui.containers.new')} onPress={() => open()} />
            </>
          }
        />
        <Group>
          {containers.map((ct, i) => (
            <Row
              key={ct.id}
              titleNode={<Txt variant="bodyMedium">{ct.name}</Txt>}
              sub={[
                f.vol(ct.capacityMl),
                ct.isWorkoutDefault ? t('ui.containers.workoutDefault').toLowerCase() : null,
                ct.showInNotifications ? t('ui.containers.inNotificationsTag') : null,
              ]
                .filter(Boolean)
                .join(' · ')}
              right={
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <View
                    style={{
                      width: 22,
                      alignItems: 'center',
                      marginRight: organize ? 0 : 4,
                    }}
                  >
                    <ContainerVectorIcon iconKey={ct.iconKey} color={c.water} size={18} />
                  </View>
                  {ct.showInNotifications && !organize ? (
                    <View style={{ width: 22, alignItems: 'center' }} accessibilityLabel={t('ui.containers.inNotificationsTag')}>
                      <Bell size={15} color={c.text3} strokeWidth={2} />
                    </View>
                  ) : null}
                  {organize ? (
                    <>
                      <IconButton
                        icon={ChevronUp}
                        label={t('ui.workouts.moveUp', { name: ct.name })}
                        color={i === 0 ? c.line : c.text}
                        onPress={i === 0 ? undefined : () => moveContainer(ct.id, 'up')}
                      />
                      <IconButton
                        icon={ChevronDown}
                        label={t('ui.workouts.moveDown', { name: ct.name })}
                        color={i === containers.length - 1 ? c.line : c.text}
                        onPress={i === containers.length - 1 ? undefined : () => moveContainer(ct.id, 'down')}
                      />
                    </>
                  ) : null}
                </View>
              }
              chevron={!organize}
              onPress={organize ? undefined : () => open(ct)}
            />
          ))}
        </Group>
        <Txt variant="footnote" tone="tertiary" oneLine={false} style={{ marginTop: 10, marginHorizontal: 4 }}>
          {t('ui.containers.orderNote')}
        </Txt>
        <Txt variant="footnote" tone="tertiary" oneLine={false} style={{ marginTop: 6, marginHorizontal: 4 }}>
          {notifyCount === 0
            ? t('ui.containers.notificationsNone')
            : t('ui.containers.notificationsNote', { max: MAX_NOTIFICATION_CONTAINERS })}
        </Txt>
      </Screen>

      <Sheet
        visible={!!edit}
        onClose={() => setEdit(null)}
        title={edit?.id ? t('ui.containers.edit') : t('ui.containers.new')}
        footer={
          edit ? (
            <View style={{ gap: 8 }}>
              <Button
                label={t('common.save')}
                block
                onPress={() => {
                  saveContainer({
                    id: edit.id,
                    name: edit.name.trim() || t('ui.containers.newName'),
                    iconKey: edit.icon,
                    colorHex: edit.color,
                    value: edit.ml,
                    unit: 'ml',
                    isWorkoutDefault: edit.workout,
                    showInNotifications: edit.notify,
                  });
                  setEdit(null);
                  island.show({
                    title: t('ui.containers.saved'),
                    tone: 'success',
                  });
                }}
              />
              {edit.id ? (
                <Button
                  label={t('ui.containers.delete')}
                  kind="plain"
                  block
                  color={c.danger}
                  icon={Trash2}
                  onPress={() => {
                    removeContainer(edit.id!);
                    setEdit(null);
                    island.show({
                      title: t('ui.containers.deleted'),
                      tone: 'neutral',
                      icon: Trash2,
                    });
                  }}
                />
              ) : null}
            </View>
          ) : null
        }
      >
        {edit ? (
          <>
            <Field label={t('ui.containers.name')} value={edit.name} onChangeText={(v) => setEdit({ ...edit, name: v })} maxLength={30} />
            <Group style={{ marginBottom: 12 }}>
              <Row
                title={t('ui.containers.capacity')}
                right={
                  <Stepper
                    value={edit.ml}
                    step={50}
                    min={50}
                    max={3000}
                    format={f.vol}
                    onChange={(v) => setEdit({ ...edit, ml: v })}
                    label={t('ui.containers.capacity')}
                    entry={{ kind: 'volume', unit: f.unit }}
                  />
                }
              />
              {(() => {
                const full = !edit.notify && !canShowInNotifications(containers, edit.id);
                return (
                  <Row
                    title={t('ui.containers.inNotifications')}
                    sub={full ? t('ui.containers.inNotificationsFull', { max: MAX_NOTIFICATION_CONTAINERS }) : t('ui.containers.inNotificationsSub')}
                    right={
                      <Toggle
                        value={edit.notify}
                        disabled={full}
                        label={t('ui.containers.inNotifications')}
                        testID="container-notify-toggle"
                        onChange={(v) => setEdit({ ...edit, notify: v })}
                      />
                    }
                  />
                );
              })()}
              <Row
                title={t('ui.containers.workoutDefault')}
                right={<Toggle value={edit.workout} label={t('ui.containers.workoutDefault')} onChange={(v) => setEdit({ ...edit, workout: v })} />}
              />
            </Group>
            <View
              style={{
                flexDirection: 'row',
                gap: 8,
                marginBottom: 6,
                flexWrap: 'wrap',
              }}
            >
              {ICONS.map((ic) => {
                const on = edit.icon === ic;
                return (
                  <Pressable
                    key={ic}
                    onPress={() => setEdit({ ...edit, icon: ic })}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={t(`ui.containers.icons.${ic}`)}
                    style={{
                      width: 48,
                      height: 48,
                      borderRadius: radius.m,
                      backgroundColor: on ? c.accentSoft : c.canvas,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <ContainerVectorIcon iconKey={ic} color={on ? c.accent : c.text2} size={22} />
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : null}
      </Sheet>
    </>
  );
}
