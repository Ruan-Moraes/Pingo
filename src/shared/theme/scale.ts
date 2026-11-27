/**
 * Design system v2 scale (mirrors `docs/redesign/prototype/kit.js`).
 * Type sizes, radii and spacing are the only values screens should use.
 */
import type { TextStyle } from 'react-native';

export const font = {
  micro: 11,
  caption: 12,
  footnote: 13,
  callout: 15,
  body: 17,
  title3: 20,
  title2: 24,
  title1: 30,
  hero: 34,
  clock: 96,
} as const;

export const radius = {
  s: 6,
  m: 10,
  l: 16,
  xl: 20,
  pill: 999,
} as const;

export const space = {
  xxs: 2,
  xs: 4,
  s: 8,
  m: 12,
  l: 16,
  xl: 20,
  xxl: 24,
  /** Horizontal screen gutter. */
  gutter: 18,
} as const;

export const tabular: TextStyle = { fontVariant: ['tabular-nums'] };

/** Letter spacing helper: CSS `em` → React Native points. */
export const em = (size: number, value: number) => size * value;
