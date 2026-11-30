import React from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { useFocusStore } from '@/app/store/useFocusStore';
import { useHydroTempoStore } from '@/app/store/useHydroTempoStore';
import type { HydrationContainer } from '@/entities/hydration-log';
import { useWaterLogger } from '@/pages/today-overview/useWaterLogger';
import { useFormat } from '@/shared/lib/useFormat';
import { useTheme } from '@/shared/theme/ThemeContext';
import { GlassWater } from '@/shared/ui/icons';
import { Card, PressScale, Txt } from '@/shared/ui/kit';
import { ContainerVectorIcon } from '@/shared/ui/primitives';

/**
 * "Time for water" during a break: the user's cups, one tap each. Logging here also counts for the
 * companion (once per break) and is stored with the break.
 */
export function BreakWaterCard({ loggedMl }: { loggedMl: number }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const c = tokens.c;
  const f = useFormat();
  const containers = useHydroTempoStore((s) => s.containers);
  const { logContainer } = useWaterLogger();
  const noteBreakWater = useFocusStore((s) => s.noteBreakWater);

  const log = (ct: HydrationContainer) => {
    logContainer(ct);
    noteBreakWater(ct.capacityMl);
  };

  return (
    <Card testID="focus-break-water">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: c.waterSoft, alignItems: 'center', justifyContent: 'center' }}>
          <GlassWater size={18} color={c.water} strokeWidth={2} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt variant="calloutStrong">{t('ui.focus.water.title')}</Txt>
          <Txt variant="footnote" tone="secondary">
            {loggedMl > 0 ? t('ui.focus.water.logged', { volume: f.vol(loggedMl) }) : t('ui.focus.water.sub')}
          </Txt>
        </View>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingTop: 12 }}>
        {containers.slice(0, 6).map((ct, i) => (
          <PressScale
            key={ct.id}
            scaleTo={0.92}
            onPress={() => log(ct)}
            accessibilityRole="button"
            accessibilityLabel={t('ui.today.containerA11y', { name: ct.name, volume: f.vol(ct.capacityMl) })}
            testID={`focus-break-water-${i}`}
            style={{ alignItems: 'center', gap: 4, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12, backgroundColor: c.waterSoft, minWidth: 64 }}
          >
            <ContainerVectorIcon iconKey={ct.iconKey} size={22} color={c.water} />
            <Txt variant="caption" num style={{ color: c.water, fontWeight: '600' }}>
              {f.vol(ct.capacityMl)}
            </Txt>
          </PressScale>
        ))}
      </ScrollView>
    </Card>
  );
}
