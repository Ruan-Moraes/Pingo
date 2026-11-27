import { Pencil } from '@/shared/ui/icons';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { BEVERAGE_HYDRATION_FACTORS, type BeverageType, type HydrationContainer } from '@/entities/hydration-log';
import { useFormat } from '@/shared/lib/useFormat';
import { useTheme } from '@/shared/theme/ThemeContext';
import { ContainerVectorIcon } from '@/shared/ui/primitives';
import { Button, Group, Row, Sheet, Txt } from '@/shared/ui/kit';
import { BEVERAGES } from './CustomWaterSheet';

/** Long-press on a container: choose the drink (its factor counts toward the goal). */
export function BeverageSheet({
  container,
  onClose,
  onPick,
  onEdit,
}: {
  container: HydrationContainer | null;
  onClose: () => void;
  onPick: (c: HydrationContainer, bev: BeverageType) => void;
  onEdit: () => void;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const f = useFormat();
  const c = tokens.c;
  return (
    <Sheet visible={!!container} onClose={onClose} testID="beverage-sheet">
      {container ? (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 }}>
            <View style={{ width: 42, height: 42, borderRadius: 10, backgroundColor: c.waterSoft, alignItems: 'center', justifyContent: 'center' }}>
              <ContainerVectorIcon iconKey={container.iconKey} color={c.water} size={20} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt variant="title3">
                {container.name} · {f.vol(container.capacityMl)}
              </Txt>
              <Txt variant="footnote" tone="secondary">
                {t('ui.bevSheet.sub')}
              </Txt>
            </View>
          </View>
          <Group>
            {BEVERAGES.map((b) => (
              <Row
                key={b}
                title={t(`ui.bev.${b}`)}
                value={`${Math.round(BEVERAGE_HYDRATION_FACTORS[b] * 100)}%`}
                onPress={() => onPick(container, b)}
              />
            ))}
          </Group>
          <View style={{ marginTop: 14 }}>
            <Button label={t('ui.bevSheet.editContainer')} kind="tonal" icon={Pencil} block onPress={onEdit} />
          </View>
        </>
      ) : null}
    </Sheet>
  );
}
