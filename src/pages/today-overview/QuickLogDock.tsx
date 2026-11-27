import { Info, Plus } from '@/shared/ui/icons';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useHydroTempoStore } from '@/app/store/useHydroTempoStore';
import type { HydrationContainer } from '@/entities/hydration-log';
import { isHintSeen, markHintSeen } from '@/shared/lib/uiHints';
import { useFormat } from '@/shared/lib/useFormat';
import { radius } from '@/shared/theme/scale';
import { useTheme } from '@/shared/theme/ThemeContext';
import { ContainerVectorIcon } from '@/shared/ui/primitives';
import { PressScale, Txt } from '@/shared/ui/kit';

/**
 * Quick-log bar pinned above the tab bar: scrollable containers with a right-edge fade that only
 * shows while more content is hidden, plus a fixed "Outro" button. One-line hold hint until first use.
 */
export function QuickLogDock({
  onLog,
  onHold,
  onOther,
}: {
  onLog: (c: HydrationContainer) => void;
  onHold: (c: HydrationContainer) => void;
  onOther: () => void;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const c = tokens.c;
  const f = useFormat();
  const containers = useHydroTempoStore((s) => s.containers);
  const bevEnabled = useHydroTempoStore((s) => s.settings.beverageTypesEnabled);
  const [hintSeen, setHintSeen] = useState(() => isHintSeen('holdContainer'));
  const [fade, setFade] = useState(true);
  const [w, setW] = useState(0);

  const seen = () => {
    if (!hintSeen) {
      markHintSeen('holdContainer');
      setHintSeen(true);
    }
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
    setFade(contentOffset.x + layoutMeasurement.width < contentSize.width - 2);
  };

  return (
    <View style={{ backgroundColor: c.canvas, paddingTop: 8, paddingHorizontal: 12, paddingBottom: 10, borderTopWidth: 1, borderTopColor: c.line }}>
      {bevEnabled && !hintSeen ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginHorizontal: 2, marginBottom: 8 }}>
          <Info size={14} color={c.text2} strokeWidth={2} />
          <Txt variant="caption" tone="secondary" style={{ flex: 1 }}>
            {t('ui.today.hintHold')}
          </Txt>
          <Pressable onPress={seen} hitSlop={10} accessibilityRole="button">
            <Txt variant="caption" style={{ color: c.accent, fontWeight: '600' }}>
              {t('ui.today.ok')}
            </Txt>
          </Pressable>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'stretch' }}>
        <View style={{ flex: 1, minWidth: 0 }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            onScroll={onScroll}
            scrollEventThrottle={32}
            onContentSizeChange={(cw) => setFade(cw > w + 2)}
            contentContainerStyle={{ gap: 6 }}
          >
            {containers.map((ct, idx) => {
              const vol = f.vol(ct.capacityMl);
              return (
                <PressScale
                  key={ct.id}
                  scaleTo={0.92}
                  testID={`quick-water-btn-${idx}`}
                  accessibilityRole="button"
                  accessibilityLabel={t('ui.today.containerA11y', { name: ct.name, volume: vol })}
                  onPress={() => {
                    seen();
                    onLog(ct);
                  }}
                  onLongPress={() => {
                    seen();
                    onHold(ct);
                  }}
                  delayLongPress={550}
                  style={{
                    minWidth: 60,
                    alignItems: 'center',
                    gap: 3,
                    borderRadius: radius.m,
                    paddingTop: 8,
                    paddingBottom: 7,
                    paddingHorizontal: 6,
                    backgroundColor: c.waterSoft,
                  }}
                >
                  <ContainerVectorIcon iconKey={ct.iconKey} color={c.water} size={20} />
                  <Txt variant="footnoteStrong" num>
                    {vol}
                  </Txt>
                </PressScale>
              );
            })}
          </ScrollView>
          {fade && w > 0 ? (
            <View pointerEvents="none" style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 24 }}>
              <Svg width={24} height="100%">
                <Defs>
                  <LinearGradient id="dockFade" x1="0" y1="0" x2="1" y2="0">
                    <Stop offset="0" stopColor={c.canvas} stopOpacity={0} />
                    <Stop offset="1" stopColor={c.canvas} stopOpacity={1} />
                  </LinearGradient>
                </Defs>
                <Rect x="0" y="0" width="24" height="100%" fill="url(#dockFade)" />
              </Svg>
            </View>
          ) : null}
        </View>
        <Pressable
          testID="quick-water-custom-btn"
          accessibilityRole="button"
          accessibilityLabel={t('ui.today.otherA11y')}
          onPress={onOther}
          style={({ pressed }) => ({
            width: 56,
            borderRadius: radius.m,
            backgroundColor: c.accentSoft,
            alignItems: 'center',
            justifyContent: 'center',
            gap: 3,
            opacity: pressed ? 0.75 : 1,
          })}
        >
          <Plus size={20} color={c.accent} strokeWidth={2} />
          <Txt variant="footnoteStrong" style={{ color: c.accent }}>
            {t('ui.today.other')}
          </Txt>
        </Pressable>
      </View>
    </View>
  );
}
