import { ChevronLeft, ChevronRight, type LucideIcon } from '@/shared/ui/icons';
import { useRouter, useSegments } from 'expo-router';
import React, { createContext, useContext } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets, type Edge } from 'react-native-safe-area-context';
import { radius, space } from '@/shared/theme/scale';
import { useTheme } from '@/shared/theme/ThemeContext';
import { Txt } from './Txt';

/** Inside a sheet, groups sit on the sunken color instead of the surface. */
export const SurfaceContext = createContext<'canvas' | 'sheet'>('canvas');

/* ---------- Screen ---------- */
export function Screen({
  children,
  dock,
  edges = ['top', 'left', 'right'],
  scroll = true,
  contentStyle,
  scrollProps,
  testID,
}: {
  children: React.ReactNode;
  /** Fixed content under the scroll area (quick-log dock, primary action). */
  dock?: React.ReactNode;
  edges?: Edge[];
  scroll?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  scrollProps?: ScrollViewProps;
  testID?: string;
}) {
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const segments = useSegments();
  // Bottom safe area (home indicator / gesture bar): the tab bar already covers it on tab screens, and a dock
  // pads itself; everywhere else the end of the content gets the inset so it never sits under the system UI.
  const needsBottom = !dock && !edges.includes('bottom') && segments[0] !== '(tabs)';
  const basePad = (StyleSheet.flatten([styles.body, contentStyle])?.paddingBottom as number | undefined) ?? 24;
  const bottomPad = needsBottom ? { paddingBottom: basePad + insets.bottom } : null;
  return (
    <SafeAreaView edges={edges} testID={testID} style={{ flex: 1, backgroundColor: tokens.c.canvas }}>
      {scroll ? (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.body, contentStyle, bottomPad]}
          {...scrollProps}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.body, { flex: 1 }, contentStyle, bottomPad]}>{children}</View>
      )}
      {dock}
    </SafeAreaView>
  );
}

/* ---------- Header ---------- */
export function Header({
  title,
  eyebrow,
  large,
  back,
  onBack,
  right,
}: {
  title: string;
  eyebrow?: string;
  large?: boolean;
  back?: boolean;
  onBack?: () => void;
  right?: React.ReactNode;
}) {
  const router = useRouter();
  const { t } = useTranslation();
  return (
    <View style={styles.header}>
      {back ? (
        <IconButton
          icon={ChevronLeft}
          size={22}
          label={t('common.back')}
          onPress={onBack ?? (() => router.back())}
          testID="header-back"
        />
      ) : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        {eyebrow ? (
          <Txt variant="footnote" tone="secondary" style={{ fontWeight: '500' }}>
            {eyebrow}
          </Txt>
        ) : null}
        <Txt variant={large ? 'largeTitle' : 'headline'} accessibilityRole="header">
          {title}
        </Txt>
      </View>
      {right ? <View style={styles.headerRight}>{right}</View> : null}
    </View>
  );
}

/* ---------- IconButton ---------- */
export function IconButton({
  icon: Icon,
  size = 20,
  label,
  onPress,
  color,
  accent,
  fill,
  testID,
  dim = 40,
}: {
  icon: LucideIcon;
  size?: number;
  label: string;
  onPress?: () => void;
  color?: string;
  accent?: boolean;
  fill?: string;
  testID?: string;
  dim?: number;
}) {
  const { tokens } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      testID={testID}
      style={({ pressed }) => [
        { width: dim, height: dim, borderRadius: dim / 2, alignItems: 'center', justifyContent: 'center' },
        pressed && { backgroundColor: tokens.c.sunken },
      ]}
    >
      <Icon size={size} strokeWidth={2} color={color ?? (accent ? tokens.c.accent : tokens.c.text)} fill={fill ?? 'none'} />
    </Pressable>
  );
}

/* ---------- Section ---------- */
export function Section({
  title,
  action,
  children,
  note,
  style,
  first,
}: {
  title?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  note?: string;
  style?: StyleProp<ViewStyle>;
  first?: boolean;
}) {
  return (
    <View style={[{ marginTop: first ? 0 : 22 }, style]}>
      {title ? (
        <View style={styles.sectionHead}>
          <Txt variant="footnoteStrong" tone="secondary" style={{ flexShrink: 1 }}>
            {title}
          </Txt>
          {action}
        </View>
      ) : null}
      {children}
      {note ? (
        <Txt variant="footnote" tone="tertiary" oneLine={false} style={{ marginTop: 8, marginHorizontal: 4 }}>
          {note}
        </Txt>
      ) : null}
    </View>
  );
}

export function LinkButton({ label, onPress, testID }: { label: string; onPress: () => void; testID?: string }) {
  const { tokens } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" hitSlop={8} testID={testID} style={{ paddingVertical: 4 }}>
      <Txt variant="calloutStrong" style={{ color: tokens.c.accent }}>
        {label}
      </Txt>
    </Pressable>
  );
}

/* ---------- Card (st-hero) ---------- */
export function Card({
  children,
  style,
  onPress,
  accessibilityLabel,
  testID,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  accessibilityLabel?: string;
  testID?: string;
}) {
  const { tokens } = useTheme();
  const surface = useContext(SurfaceContext) === 'sheet' ? tokens.c.sunken : tokens.c.surface;
  const base: ViewStyle = { backgroundColor: surface, borderRadius: radius.l, padding: 16 };
  if (!onPress)
    return (
      <View style={[base, style]} testID={testID}>
        {children}
      </View>
    );
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      style={({ pressed }) => [base, style, pressed && { opacity: 0.85 }]}
    >
      {children}
    </Pressable>
  );
}

/* ---------- Group + Row ---------- */

export function Group({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const { tokens } = useTheme();
  const surface = useContext(SurfaceContext) === 'sheet' ? tokens.c.sunken : tokens.c.surface;
  // Fragments are unwrapped so every row/block gets its position (and its top hairline).
  const flat: React.ReactNode[] = [];
  const walk = (nodes: React.ReactNode) =>
    React.Children.forEach(nodes, (child) => {
      if (React.isValidElement(child) && child.type === React.Fragment) walk((child.props as { children?: React.ReactNode }).children);
      else if (child != null && child !== false) flat.push(child);
    });
  walk(children);
  let i = 0;
  const rows = flat.map((child, k) => {
    if (!React.isValidElement(child)) return child;
    const idx = i++;
    return React.cloneElement(child as React.ReactElement<{ _index?: number }>, { _index: idx, key: child.key ?? k });
  });
  return <View style={[{ backgroundColor: surface, borderRadius: radius.l, overflow: 'hidden' }, style]}>{rows}</View>;
}

/** Hairline separator for custom blocks placed inside a Group. */
export function GroupBlock({
  children,
  _index,
  style,
}: {
  children: React.ReactNode;
  _index?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { tokens } = useTheme();
  return (
    <View
      style={[
        { padding: 14 },
        _index ? { borderTopWidth: StyleSheet.hairlineWidth * 2, borderTopColor: tokens.c.line } : null,
        style,
      ]}
    >
      {children}
    </View>
  );
}

export interface TileSpec {
  icon: LucideIcon;
  bg: string;
  fg: string;
}

export function Tile({ icon: Icon, bg, fg, size = 32, iconSize = 18, r = 10 }: TileSpec & { size?: number; iconSize?: number; r?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: r, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Icon size={iconSize} color={fg} strokeWidth={2} />
    </View>
  );
}

export function Row({
  icon: Icon,
  tile,
  title,
  titleNode,
  sub,
  value,
  right,
  chevron,
  danger,
  onPress,
  onLongPress,
  testID,
  accessibilityLabel,
  _index,
  selected,
}: {
  icon?: LucideIcon;
  tile?: TileSpec;
  title?: string;
  titleNode?: React.ReactNode;
  sub?: string;
  value?: string;
  right?: React.ReactNode;
  chevron?: boolean;
  danger?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  testID?: string;
  accessibilityLabel?: string;
  selected?: boolean;
  _index?: number;
}) {
  const { tokens } = useTheme();
  const c = tokens.c;
  const content = (
    <>
      {/* Separators run edge to edge across the card: an indented line leaves a gap at the start. */}
      {_index ? <View style={[styles.sep, { backgroundColor: c.line }]} /> : null}
      {tile ? <Tile {...tile} /> : null}
      {Icon && !tile ? (
        <View style={{ width: 22, alignItems: 'center' }}>
          <Icon size={20} strokeWidth={2} color={danger ? c.danger : c.text2} />
        </View>
      ) : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        {titleNode ?? (
          <Txt variant="bodyMedium" style={danger ? { color: c.danger } : null}>
            {title}
          </Txt>
        )}
        {sub ? (
          <Txt variant="footnote" tone="secondary" style={{ marginTop: 1 }}>
            {sub}
          </Txt>
        ) : null}
      </View>
      {value ? (
        <Txt variant="callout" tone="secondary" num style={{ flexShrink: 0, maxWidth: '45%' }}>
          {value}
        </Txt>
      ) : null}
      {right}
      {chevron ? <ChevronRight size={18} color={c.text3} strokeWidth={2} /> : null}
    </>
  );
  if (!onPress && !onLongPress)
    return (
      <View style={styles.row} testID={testID}>
        {content}
      </View>
    );
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={selected != null ? { selected } : undefined}
      testID={testID}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: c.sunken }]}
    >
      {content}
    </Pressable>
  );
}

/* ---------- EmptyState ---------- */
export function EmptyState({
  icon: Icon,
  title,
  body,
  action,
}: {
  icon?: LucideIcon;
  title: string;
  body?: string;
  action?: React.ReactNode;
}) {
  const { tokens } = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 36, paddingHorizontal: 16 }}>
      {Icon ? <Icon size={28} color={tokens.c.text3} strokeWidth={2} /> : null}
      <Txt variant="headline" style={{ marginTop: 10, marginBottom: 4, textAlign: 'center' }}>
        {title}
      </Txt>
      {body ? (
        <Txt variant="callout" tone="secondary" oneLine={false} style={{ textAlign: 'center' }}>
          {body}
        </Txt>
      ) : null}
      {action ? <View style={{ marginTop: 14 }}>{action}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: space.gutter, paddingBottom: 24 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 6, paddingBottom: 12, minHeight: 48 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: 8,
    gap: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 52,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  sep: { position: 'absolute', top: 0, left: 0, right: 0, height: StyleSheet.hairlineWidth * 2 },
});
