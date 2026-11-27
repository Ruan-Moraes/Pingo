import { Check } from '@/shared/ui/icons';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useHydroTempoStore } from '@/app/store/useHydroTempoStore';
import type { BeverageType, HydrationContainer } from '@/entities/hydration-log';
import { useFormat } from '@/shared/lib/useFormat';
import { triggerHaptic } from '@/shared/ui/primitives';
import { useIsland } from '@/shared/ui/kit';

/**
 * Logs water and shows the island with Undo. When the log crosses the daily goal it celebrates
 * instead (success tone + success haptic), as in the prototype `addLog`.
 */
export function useWaterLogger() {
  const { t } = useTranslation();
  const f = useFormat();
  const island = useIsland();

  const announce = useCallback(
    (id: string, volumeMl: number, bev: BeverageType, wasMet: boolean) => {
      const s = useHydroTempoStore.getState();
      const h = s.todayHydration;
      const haptics = s.settings.vibrationEnabled;
      const undo = () => useHydroTempoStore.getState().removeHydrationEntry(id);
      if (!wasMet && h.goalMet) {
        triggerHaptic('success', haptics);
        island.show({
          title: t('ui.today.goalReached'),
          sub: t('ui.today.goalReachedSub', { consumed: f.vol(h.consumedEffectiveMl) }),
          tone: 'success',
          icon: Check,
          onUndo: undo,
        });
        return;
      }
      triggerHaptic('light', haptics);
      const pct = h.totalGoalMl > 0 ? Math.round((h.consumedEffectiveMl / h.totalGoalMl) * 100) : 0;
      island.show({
        title: t('ui.today.added', { volume: f.vol(volumeMl), beverage: t(`ui.bevLower.${bev}`) }),
        sub: h.goalMet
          ? t('ui.today.addedSubMet', { consumed: f.vol(h.consumedEffectiveMl) })
          : t('ui.today.addedSub', { consumed: f.vol(h.consumedEffectiveMl), goal: f.vol(h.totalGoalMl), pct }),
        tone: 'water',
        onUndo: undo,
      });
    },
    [f, island, t],
  );

  const logContainer = useCallback(
    (ct: HydrationContainer, bev?: BeverageType) => {
      const s = useHydroTempoStore.getState();
      const wasMet = s.todayHydration.goalMet;
      const beverage = bev ?? ct.defaultBeverageType;
      const id =
        bev && bev !== ct.defaultBeverageType
          ? s.logCustomWater({ value: ct.capacityMl, unit: 'ml', beverageType: bev })
          : s.quickLogContainer(ct);
      announce(id, ct.capacityMl, beverage, wasMet);
    },
    [announce],
  );

  const logCustom = useCallback(
    (ml: number, bev: BeverageType, when?: { logicalDate: string; loggedAtIso: string } | null) => {
      const s = useHydroTempoStore.getState();
      const wasMet = s.todayHydration.goalMet;
      const id = s.logCustomWater({
        value: ml,
        unit: 'ml',
        beverageType: bev,
        logicalDate: when?.logicalDate,
        loggedAtIso: when?.loggedAtIso,
      });
      announce(id, ml, bev, wasMet);
    },
    [announce],
  );

  return { logContainer, logCustom };
}
