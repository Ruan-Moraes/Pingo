import React from 'react';
import Svg, { Line, Rect, Text as SvgText } from 'react-native-svg';
import { useTheme } from '@/shared/theme/ThemeContext';

export interface BarDatum {
  value: number;
  label?: string;
  /** Overrides the bar color (e.g. goal met vs. missed). */
  color?: string;
  /** Optional value stacked on top in another color (e.g. interrupted minutes). */
  stack?: { value: number; color: string };
}

/**
 * Plain SVG bar chart in the style of History › Trends: rounded bars, labels under them, optional dashed
 * goal line. No chart library (react-native-svg only).
 */
export function BarChart({
  data,
  width,
  height = 140,
  color,
  goal,
  max,
  labelEvery,
  accessibilityLabel,
}: {
  data: BarDatum[];
  width: number;
  height?: number;
  color: string;
  goal?: number | null;
  max?: number;
  /** Show every Nth label (auto: all up to 12 bars, else every 7th). */
  labelEvery?: number;
  accessibilityLabel?: string;
}) {
  const { tokens } = useTheme();
  const c = tokens.c;
  const n = Math.max(1, data.length);
  const bw = width / n;
  const gap = n > 12 ? 2 : n > 7 ? 5 : 8;
  const top = Math.max(1, max ?? 0, goal ? goal * 1.2 : 0, ...data.map((d) => d.value + (d.stack?.value ?? 0)));
  const plotH = height - 30;
  const base = height - 20;
  const every = labelEvery ?? (n <= 12 ? 1 : 7);
  const gy = goal ? base - (goal / top) * plotH : null;
  return (
    <Svg width={width} height={height} accessibilityLabel={accessibilityLabel} accessible={!!accessibilityLabel}>
      {data.map((d, i) => {
        const h = Math.max(0, (d.value / top) * plotH);
        const sh = d.stack ? Math.max(0, (d.stack.value / top) * plotH) : 0;
        const x = i * bw + gap / 2;
        const w = Math.max(1, bw - gap);
        const rx = n > 12 ? 1.5 : 3;
        return (
          <React.Fragment key={i}>
            {h > 0 ? <Rect x={x} y={base - h} width={w} height={h} rx={rx} fill={d.color ?? color} /> : null}
            {sh > 0 ? <Rect x={x} y={base - h - sh} width={w} height={sh} rx={rx} fill={d.stack!.color} /> : null}
          </React.Fragment>
        );
      })}
      {gy !== null ? <Line x1={0} x2={width} y1={gy} y2={gy} stroke={c.text3} strokeWidth={1} strokeDasharray="4 4" /> : null}
      {data.map((d, i) =>
        d.label && i % every === 0 ? (
          // Edge labels hug the edges so they are never clipped (e.g. "0:00" on a 24-hour chart).
          <SvgText
            key={`l${i}`}
            x={i === 0 && n > 12 ? 0 : i === n - 1 && n > 12 ? width : i * bw + bw / 2}
            y={height - 4}
            textAnchor={i === 0 && n > 12 ? 'start' : i === n - 1 && n > 12 ? 'end' : 'middle'}
            fontSize={11}
            fill={c.text3}
          >
            {d.label}
          </SvgText>
        ) : null,
      )}
    </Svg>
  );
}
