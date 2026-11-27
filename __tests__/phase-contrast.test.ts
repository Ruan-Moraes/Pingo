import {
  AA_TEXT,
  APCA_TEXT,
  apcaContrast,
  buildSemanticTokens,
  deltaE,
  ensureContrast,
  getContrastRatio,
  hueDistance,
  PALETTE_PRESETS,
  phaseInk,
  readable,
} from '../src/shared/theme/tokens';

// Defaults (`DEFAULT_TIMER_PHASE_COLORS`) + every swatch offered in Settings › Appearance.
const PRESETS = ['#D97706', '#059669', '#0284C7', '#7C3AED', '#0D9488', '#DC2626', '#334155'];

function expectAccessible(color: string) {
  const ink = phaseInk(color);
  // Both standards: WCAG 2 AA (4.5:1) and APCA Lc 60, for primary text, secondary text and pill text.
  expect(readable(ink.fg, ink.bg)).toBe(true);
  expect(readable(ink.muted, ink.bg)).toBe(true);
  expect(readable(ink.fg, ink.tint)).toBe(true);
  return ink;
}

describe('phaseInk', () => {
  it.each(PRESETS)('makes every text on %s pass WCAG AA and APCA Lc 60', (color) => {
    const ink = expectAccessible(color);
    // Only lightness may move, and only a little: the hue stays the user's.
    expect(deltaE(color, ink.bg)).toBeLessThan(0.1);
    expect(hueDistance(color, ink.bg)).toBeLessThan(6);
  });

  it('keeps colors that already pass exactly as chosen', () => {
    for (const c of ['#7C3AED', '#DC2626', '#334155', '#EAB308']) {
      expect(phaseInk(c).bg).toBe(c);
      expect(phaseInk(c).shifted).toBe(false);
    }
  });

  it('uses white on the default green, not dark ink that only passes WCAG on paper', () => {
    // Dark ink on #059669: 5.16:1 (WCAG AA) but APCA Lc 39 — poor in practice.
    expect(getContrastRatio('#090D16', '#059669')).toBeGreaterThan(AA_TEXT);
    expect(Math.abs(apcaContrast('#090D16', '#059669'))).toBeLessThan(APCA_TEXT);
    const ink = phaseInk('#059669');
    expect(ink.fg).toBe('#FFFFFF');
    expect(ink.lc).toBeGreaterThanOrEqual(75);
  });

  it('raises contrast on pills instead of lowering it', () => {
    for (const c of PRESETS) {
      const ink = phaseInk(c);
      expect(getContrastRatio(ink.fg, ink.tint)).toBeGreaterThan(getContrastRatio(ink.fg, ink.bg));
    }
  });

  it('keeps secondary text visibly softer when there is room for it', () => {
    const ink = phaseInk('#334155');
    expect(ink.muted).not.toBe(ink.fg);
    expect(getContrastRatio(ink.muted, ink.bg)).toBeLessThan(getContrastRatio(ink.fg, ink.bg));
  });

  it('handles the extremes (white, black, mid grey)', () => {
    for (const c of ['#FFFFFF', '#000000', '#777777']) expectAccessible(c);
  });

  it('holds for any color (2,000 random colors, deterministic)', () => {
    let seed = 42;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    for (let i = 0; i < 2000; i++) {
      const hex = `#${Math.floor(rand() * 0xffffff)
        .toString(16)
        .padStart(6, '0')
        .toUpperCase()}`;
      expectAccessible(hex);
    }
  });
});

describe('app palette', () => {
  const textPairs = (c: ReturnType<typeof buildSemanticTokens>['c']) => {
    const surfaces = [c.canvas, c.surface, c.sunken];
    const texts = { text: c.text, text2: c.text2, text3: c.text3, accent: c.accent, water: c.water, workout: c.workout, success: c.success, warning: c.warning, danger: c.danger };
    return Object.entries(texts).flatMap(([name, fg]) => surfaces.map((bg) => [name, fg, bg] as const));
  };

  it.each(PALETTE_PRESETS.flatMap((p) => (['light', 'dark'] as const).map((s) => [p.id, s] as const)))(
    '%s (%s): every text color reaches 4.5:1 on canvas, surface and sunken',
    (paletteId, scheme) => {
      const { c } = buildSemanticTokens(scheme, { paletteId });
      for (const [name, fg, bg] of textPairs(c)) {
        expect([name, bg, getContrastRatio(fg, bg) >= AA_TEXT]).toEqual([name, bg, true]);
      }
      expect(getContrastRatio(c.onAccent, c.accent)).toBeGreaterThanOrEqual(AA_TEXT);
      // Built-in palettes are tuned, so they never show the "adjusted" note.
      expect(c.accentAdjusted).toBe(false);
    },
  );

  it('adjusts any custom accent / water color to read as text, keeping its hue', () => {
    let seed = 7;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    for (let i = 0; i < 500; i++) {
      const hex = `#${Math.floor(rand() * 0xffffff)
        .toString(16)
        .padStart(6, '0')
        .toUpperCase()}`;
      for (const scheme of ['light', 'dark'] as const) {
        const { c } = buildSemanticTokens(scheme, { paletteId: 'hydro_cobalt', customPrimaryHex: hex, customHydrationHex: hex });
        for (const bg of [c.canvas, c.surface, c.sunken]) {
          expect(getContrastRatio(c.accent, bg)).toBeGreaterThanOrEqual(AA_TEXT);
          expect(getContrastRatio(c.water, bg)).toBeGreaterThanOrEqual(AA_TEXT);
        }
        expect(getContrastRatio(c.onAccent, c.accent)).toBeGreaterThanOrEqual(AA_TEXT);
      }
    }
  });

  it('ensureContrast leaves passing colors alone', () => {
    expect(ensureContrast('#2F5BEA', '#F6F7F9', 3)).toBe('#2F5BEA');
  });
});
