import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useShallow } from 'zustand/react/shallow';
import { useFocusStore, type CompanionMood } from '@/app/store/useFocusStore';
import { COMPANION_CATALOG, type CompanionItem, type CompanionSlot } from '@/entities/focus';
import { useTheme } from '@/shared/theme/ThemeContext';
import { Check, Droplet, Lock, Sparkles } from '@/shared/ui/icons';
import { Card, Header, PressScale, Screen, Section, Segmented, Txt, useIsland } from '@/shared/ui/kit';
import { CompanionView } from '@/pages/focus-timer/CompanionView';

const SLOTS: CompanionSlot[] = ['hat', 'face', 'neck', 'scene'];

/** The companion and its collection: one balance, one grid per slot. Tap to buy (and wear) or to wear. */
export function CompanionPage() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const c = tokens.c;
  const island = useIsland();
  const { companion, buyItem, equipItem } = useFocusStore(
    useShallow((s) => ({ companion: s.companion, buyItem: s.buyItem, equipItem: s.equipItem })),
  );
  const [slot, setSlot] = useState<CompanionSlot>('hat');
  const [preview, setPreview] = useState<CompanionMood>('idle');

  const tap = (item: CompanionItem) => {
    const owned = companion.owned.includes(item.id);
    const name = t(`ui.focus.items.${item.id}`);
    if (owned) {
      equipItem(item.slot, companion.equipped[item.slot] === item.id ? null : item.id);
      return;
    }
    const res = buyItem(item.id);
    if (res === 'ok') {
      setPreview('happy');
      setTimeout(() => setPreview('idle'), 2500);
      island.show({ title: t('ui.focus.companion.bought', { item: name }), tone: 'success', icon: Sparkles, compact: true });
    } else if (res === 'insufficient') {
      island.show({ title: t('ui.focus.companion.notEnough', { count: item.cost - companion.coins }), tone: 'neutral', compact: true });
    }
  };

  const items = COMPANION_CATALOG.filter((i) => i.slot === slot);

  return (
    <Screen testID="focus-companion-screen">
      <Header title={t('ui.focus.companion.title')} eyebrow={t('ui.focus.companion.sub')} back />
      <Card style={{ alignItems: 'center', paddingVertical: 20 }}>
        <CompanionView mood={preview} equipped={companion.equipped} size={150} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 }}>
          <Droplet size={18} color={c.water} strokeWidth={2.2} />
          <Txt variant="title3" num>{t('ui.focus.companion.coins', { count: companion.coins })}</Txt>
        </View>
        <Txt variant="footnote" tone="secondary" oneLine={false} style={{ textAlign: 'center', marginTop: 6, paddingHorizontal: 12 }}>
          {t('ui.focus.companion.how')}
        </Txt>
      </Card>

      <Section>
        <Segmented options={SLOTS.map((s) => ({ value: s, label: t(`ui.focus.companion.slots.${s}`) }))} value={slot} onChange={setSlot} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 }}>
          {items.map((item) => {
            const owned = companion.owned.includes(item.id);
            const wearing = companion.equipped[item.slot] === item.id;
            const affordable = companion.coins >= item.cost;
            const name = t(`ui.focus.items.${item.id}`);
            return (
              <PressScale
                key={item.id}
                onPress={() => tap(item)}
                accessibilityRole="button"
                accessibilityState={{ selected: wearing }}
                accessibilityLabel={owned ? `${name}, ${wearing ? t('ui.focus.companion.wearing') : t('ui.focus.companion.wear')}` : t('ui.focus.companion.buyA11y', { item: name, cost: item.cost })}
                testID={`focus-item-${item.id}`}
                style={{
                  width: '31%',
                  alignItems: 'center',
                  paddingVertical: 10,
                  borderRadius: 14,
                  backgroundColor: c.surface,
                  borderWidth: wearing ? 2 : 1,
                  borderColor: wearing ? c.focus : c.line,
                  opacity: owned || affordable ? 1 : 0.6,
                }}
              >
                <CompanionView mood="idle" equipped={{ [item.slot]: item.id }} size={64} animated={false} />
                <Txt variant="caption" style={{ marginTop: 4, paddingHorizontal: 4 }}>{name}</Txt>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 2 }}>
                  {wearing ? (
                    <Check size={13} color={c.focus} strokeWidth={3} />
                  ) : owned ? null : affordable ? (
                    <Droplet size={12} color={c.water} strokeWidth={2.4} />
                  ) : (
                    <Lock size={12} color={c.text3} strokeWidth={2.4} />
                  )}
                  <Txt variant="micro" tone={wearing ? 'focus' : owned ? 'secondary' : 'tertiary'} num>
                    {wearing ? t('ui.focus.companion.wearing') : owned ? t('ui.focus.companion.wear') : String(item.cost)}
                  </Txt>
                </View>
              </PressScale>
            );
          })}
        </View>
      </Section>
    </Screen>
  );
}
