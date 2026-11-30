import {
  buildSemanticTokens,
  ensureContrast,
  getContrastRatio,
  hueDistance,
  PALETTE_PRESETS,
} from '@/shared/theme/tokens';

describe('Design system v2 tokens', () => {
  it('keeps every preset accent at >= 3:1 against the canvas and readable text on it', () => {
    for (const preset of PALETTE_PRESETS) {
      for (const scheme of ['light', 'dark'] as const) {
        const { c } = buildSemanticTokens(scheme, { paletteId: preset.id });
        expect(getContrastRatio(c.accent, c.canvas)).toBeGreaterThanOrEqual(3);
        expect(getContrastRatio(c.accent, c.onAccent)).toBeGreaterThanOrEqual(4);
        expect(getContrastRatio(c.text, c.canvas)).toBeGreaterThanOrEqual(12);
        expect(getContrastRatio(c.water, c.canvas)).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('keeps the focus color readable as text and under its on-color, in both themes', () => {
    for (const scheme of ['light', 'dark'] as const) {
      const { c } = buildSemanticTokens(scheme, { paletteId: 'hydro_cobalt' });
      for (const bg of [c.canvas, c.surface, c.sunken]) {
        expect(getContrastRatio(c.focus, bg)).toBeGreaterThanOrEqual(4.5);
      }
      expect(getContrastRatio(c.focus, c.onFocus)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('adjusts a too-light custom accent and flags it', () => {
    const { c } = buildSemanticTokens('light', { paletteId: 'hydro_cobalt', customPrimaryHex: '#FFF59D' });
    expect(c.accentAdjusted).toBe(true);
    expect(getContrastRatio(c.accent, c.canvas)).toBeGreaterThanOrEqual(3);
  });

  it('keeps a custom accent that already passes', () => {
    expect(ensureContrast('#2F5BEA', '#F6F7F9', 3)).toBe('#2F5BEA');
  });

  it('warns when the accent is close to a domain color', () => {
    const { c } = buildSemanticTokens('light', { paletteId: 'hydro_cobalt', customPrimaryHex: '#0E8AA8' });
    expect(c.accentNear).toBe('water');
    expect(hueDistance('#FF0000', '#00FFFF')).toBe(180);
  });
});
