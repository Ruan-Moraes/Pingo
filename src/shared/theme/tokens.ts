/**
 * W3C WCAG 2.2 Contrast Guardian & Semantic Palette Engine (`RF-CFG-005`, `RF-CFG-006`, `RN-025`).
 */

export type ThemeMode = 'SYSTEM' | 'LIGHT' | 'DARK';
export type ResolvedScheme = 'light' | 'dark';

export interface PalettePreset {
  id: string;
  nameKey: string;
  light: {
    primary: string;
    accent: string;
    hydration: string;
  };
  dark: {
    primary: string;
    accent: string;
    hydration: string;
  };
}

export const PALETTE_PRESETS: readonly PalettePreset[] = [
  {
    id: 'hydro_cobalt',
    nameKey: 'settings.appearance.palettes.hydro_cobalt',
    light: { primary: '#2F5BEA', accent: '#059669', hydration: '#0E7C9A' },
    dark: { primary: '#7C9BFF', accent: '#34D399', hydration: '#2CC6E8' },
  },
  {
    id: 'pulse_emerald',
    nameKey: 'settings.appearance.palettes.pulse_emerald',
    light: { primary: '#057C57', accent: '#0284C7', hydration: '#0E7C9A' },
    dark: { primary: '#43D19E', accent: '#38BDF8', hydration: '#2CC6E8' },
  },
  {
    id: 'kinetic_amber',
    nameKey: 'settings.appearance.palettes.kinetic_amber',
    light: { primary: '#C2410C', accent: '#0284C7', hydration: '#0E7C9A' },
    dark: { primary: '#FF8A4C', accent: '#38BDF8', hydration: '#2CC6E8' },
  },
  {
    id: 'violet_flow',
    nameKey: 'settings.appearance.palettes.violet_flow',
    light: { primary: '#6D3FD8', accent: '#0D9488', hydration: '#0E7C9A' },
    dark: { primary: '#A88BFF', accent: '#2DD4BF', hydration: '#2CC6E8' },
  },
  {
    id: 'high_contrast',
    nameKey: 'settings.appearance.palettes.high_contrast',
    light: { primary: '#0033A0', accent: '#006D32', hydration: '#0E7C9A' },
    dark: { primary: '#FFD60A', accent: '#22D3EE', hydration: '#2CC6E8' },
  },
] as const;

export const DEFAULT_TIMER_PHASE_COLORS = {
  prep: '#D97706',
  work: '#059669',
  rest: '#0284C7',
  transition: '#7C3AED',
  done: '#0D9488',
} as const;

export function isValidHexColor(hex: string): boolean {
  return /^#([0-9A-Fa-f]{6})$/.test(hex.trim());
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = isValidHexColor(hex) ? hex.trim().slice(1) : '0284C7';
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

/** Relative luminance per W3C WCAG 2.2 formula. */
export function getRelativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/** Contrast ratio between two hex colors (`1.0` to `21.0`). */
export function getContrastRatio(hexA: string, hexB: string): number {
  const l1 = getRelativeLuminance(hexA);
  const l2 = getRelativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Math.round(((lighter + 0.05) / (darker + 0.05)) * 100) / 100;
}

/**
 * Automatically selects `#FFFFFF` or `#090D16` foreground text to guarantee maximum WCAG legibility
 * over any custom user background color (`RN-025`).
 */
export function getAccessibleOnColor(backgroundHex: string): '#FFFFFF' | '#090D16' {
  const whiteContrast = getContrastRatio(backgroundHex, '#FFFFFF');
  const darkContrast = getContrastRatio(backgroundHex, '#090D16');
  return whiteContrast >= darkContrast ? '#FFFFFF' : '#090D16';
}

export function withAlpha(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  const clamped = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${clamped})`;
}

/** Linear mix between two hex colors (`t` in 0..1). */
export function mixHex(a: string, b: string, t: number): string {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  const ch = (x: number, y: number) =>
    Math.max(0, Math.min(255, Math.round(x + (y - x) * t)))
      .toString(16)
      .padStart(2, '0');
  return `#${ch(A.r, B.r)}${ch(A.g, B.g)}${ch(A.b, B.b)}`.toUpperCase();
}

/** WCAG AA for normal-size text. */
export const AA_TEXT = 4.5;
/** APCA Lc for readable UI text (labels, 15–17 px semibold). APCA's body-text level is 75; 60 is its floor for content text. */
export const APCA_TEXT = 60;

/**
 * APCA-W3 0.0.98G contrast (Lc, about −108..106; the sign is polarity, use the absolute value).
 * WCAG 2's ratio overrates dark text on saturated mid-tones (green, blue, orange): #059669 gives
 * 5.16:1 with dark ink but only Lc 39, below any APCA text level. APCA tracks perceived lightness better.
 */
export function apcaContrast(textHex: string, bgHex: string): number {
  const y = (hex: string) => {
    const { r, g, b } = hexToRgb(hex);
    const f = (c: number) => (c / 255) ** 2.4;
    const v = 0.2126729 * f(r) + 0.7151522 * f(g) + 0.072175 * f(b);
    return v > 0.022 ? v : v + (0.022 - v) ** 1.414;
  };
  const yt = y(textHex);
  const yb = y(bgHex);
  if (yb > yt) {
    const s = (yb ** 0.56 - yt ** 0.57) * 1.14;
    return s < 0.1 ? 0 : Math.round((s - 0.027) * 1000) / 10;
  }
  const s = (yb ** 0.65 - yt ** 0.62) * 1.14;
  return s > -0.1 ? 0 : Math.round((s + 0.027) * 1000) / 10;
}

// --- OKLCH (perceptual lightness / chroma / hue), used to change lightness without graying the color ---
const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const gam = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

export function hexToOklch(hex: string): { l: number; c: number; h: number } {
  const { r: R, g: G, b: B } = hexToRgb(hex);
  const r = lin(R / 255);
  const g = lin(G / 255);
  const b = lin(B / 255);
  const l_ = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m_ = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s_ = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_;
  const a = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_;
  const bb = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_;
  return { l: L, c: Math.hypot(a, bb), h: Math.atan2(bb, a) };
}

function oklchToRgb(l: number, c: number, h: number): [number, number, number] {
  const a = c * Math.cos(h);
  const b = c * Math.sin(h);
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
    -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
    -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
  ];
}

/** The same hue and (as far as sRGB allows) the same chroma, at OKLCH lightness `l`. */
export function withLightness(hex: string, l: number): string {
  const { c, h } = hexToOklch(hex);
  const L = Math.max(0, Math.min(1, l));
  let C = c;
  let rgb = oklchToRgb(L, C, h);
  // Out of gamut: drop chroma until it fits (keeps hue and lightness).
  while (C > 0 && rgb.some((v) => v < -0.0005 || v > 1.0005)) {
    C = Math.max(0, C - 0.004);
    rgb = oklchToRgb(L, C, h);
  }
  const hx = (v: number) =>
    Math.round(Math.max(0, Math.min(1, gam(Math.max(0, Math.min(1, v))))) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${hx(rgb[0])}${hx(rgb[1])}${hx(rgb[2])}`.toUpperCase();
}

/** Perceptual distance (OKLab ΔE, 0..~1). 0.02 is about the smallest difference people notice side by side. */
export function deltaE(a: string, b: string): number {
  const A = hexToOklch(a);
  const B = hexToOklch(b);
  const ax = A.c * Math.cos(A.h) - B.c * Math.cos(B.h);
  const ay = A.c * Math.sin(A.h) - B.c * Math.sin(B.h);
  return Math.hypot(A.l - B.l, ax, ay);
}

/** Both standards: WCAG 2 ratio ≥ `ratio` and APCA |Lc| ≥ `lc`. */
export function readable(text: string, bg: string, ratio = AA_TEXT, lc = APCA_TEXT): boolean {
  return getContrastRatio(text, bg) >= ratio && Math.abs(apcaContrast(text, bg)) >= lc;
}

/**
 * Moves `hex` along OKLCH lightness (hue kept), toward `dir` (+1 lighter, −1 darker), the minimum
 * needed for `ok` to pass. Returns the color and how far it moved (ΔL), or null if it never passes.
 */
function shiftUntil(hex: string, dir: 1 | -1, ok: (c: string) => boolean): { color: string; dl: number } | null {
  const l0 = hexToOklch(hex).l;
  if (ok(hex)) return { color: hex, dl: 0 };
  for (let k = 1; k <= 200; k++) {
    const l = l0 + dir * k * 0.005;
    if (l < 0 || l > 1) break;
    const c = withLightness(hex, l);
    if (ok(c)) return { color: c, dl: k * 0.005 };
  }
  return null;
}

export interface PhaseInk {
  /** Background to paint. The chosen color, or the same hue at the nearest lightness where text is readable. */
  bg: string;
  /** Primary text/icon color: white or dark ink. */
  fg: string;
  /** Secondary text: `fg` blended into `bg` as far as both standards allow (on `bg` and on `tint`). */
  muted: string;
  /** Pills/buttons: `bg` moved in lightness *away* from `fg`, so text on them gains contrast. */
  tint: string;
  /** WCAG 2 ratio of `fg` on `bg`. */
  contrast: number;
  /** APCA Lc of `fg` on `bg` (absolute). */
  lc: number;
  /** True when `bg` differs from the chosen color. */
  shifted: boolean;
}

const INK = '#090D16';
const WHITE = '#FFFFFF';
const TINT_DL = 0.07;
const MUTED_MIN_ALPHA = 0.55;

/**
 * Text colors for a colored full-screen surface (workout phases), computed from the color itself.
 *
 * 1. For white and for dark ink, find the smallest OKLCH lightness change of the background (same hue)
 *    that makes the text pass **both** WCAG 2 AA (4.5:1) and APCA Lc 60. Pick the text that needs the
 *    smaller change; on a tie, the higher APCA. This is why green/blue/orange get white text on a slightly
 *    deeper shade instead of dark text that is "AA" on paper but reads poorly (Lc ≈ 39).
 * 2. `tint` (pills) = `bg` moved 0.07 lightness away from `fg` — never toward it, which would lower contrast.
 * 3. `muted` = the softest mix of `fg` into `bg` that still passes both standards on `bg` and on `tint`.
 */
const phaseInkCache = new Map<string, PhaseInk>();

export function phaseInk(color: string): PhaseInk {
  const chosen = isValidHexColor(color) ? color.toUpperCase() : '#0284C7';
  const cached = phaseInkCache.get(chosen);
  if (cached) return cached;
  const ink = computePhaseInk(chosen);
  if (phaseInkCache.size > 64) phaseInkCache.clear();
  phaseInkCache.set(chosen, ink);
  return ink;
}

function computePhaseInk(chosen: string): PhaseInk {
  const options = ([WHITE, INK] as const).map((fg) => {
    const r = shiftUntil(chosen, fg === WHITE ? -1 : 1, (b) => readable(fg, b));
    return r ? { fg, bg: r.color, dl: r.dl, lc: Math.abs(apcaContrast(fg, r.color)) } : null;
  });
  const valid = options.filter((o): o is NonNullable<typeof o> => o !== null);
  valid.sort((a, b) => a.dl - b.dl || b.lc - a.lc);
  const best = valid[0] ?? { fg: WHITE, bg: '#000000', dl: 1, lc: 0 };
  const { fg, bg } = best;
  const away = fg === WHITE ? -1 : 1;
  const lb = hexToOklch(bg).l;
  let tint = withLightness(bg, lb + away * TINT_DL);
  // Pure white/black backgrounds can't move further away: step toward the text instead (still readable).
  if (deltaE(tint, bg) < 0.03) tint = withLightness(bg, lb - away * TINT_DL);
  let muted: string = fg;
  for (let a = MUTED_MIN_ALPHA; a <= 1.0001; a += 0.01) {
    const onBg = mixHex(bg, fg, a);
    if (readable(onBg, bg) && readable(mixHex(tint, fg, a), tint)) {
      muted = onBg;
      break;
    }
  }
  return {
    bg,
    fg,
    muted,
    tint,
    contrast: getContrastRatio(fg, bg),
    lc: Math.abs(apcaContrast(fg, bg)),
    shifted: bg !== chosen,
  };
}

/** Hue in degrees (0..360). Grays return 0. */
export function getHue(hex: string): number {
  const { r: R, g: G, b: B } = hexToRgb(hex);
  const r = R / 255;
  const g = G / 255;
  const b = B / 255;
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const d = mx - mn;
  if (!d) return 0;
  const x = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (x * 60 + 360) % 360;
}

export function hueDistance(a: string, b: string): number {
  const d = Math.abs(getHue(a) - getHue(b));
  return Math.min(d, 360 - d);
}

/**
 * Guarantees a minimum WCAG contrast of `hex` against every background in `bg`, changing only its OKLCH
 * lightness (lighter on dark backgrounds, darker on light ones), so the hue stays the user's. Keeps the
 * color unchanged whenever it already passes.
 */
export function ensureContrast(hex: string, bg: string | readonly string[], min: number): string {
  const bgs = typeof bg === 'string' ? [bg] : bg;
  const dir = getRelativeLuminance(bgs[0]!) < 0.2 ? 1 : -1;
  const r = shiftUntil(hex, dir, (c) => bgs.every((b) => getContrastRatio(c, b) >= min));
  return r ? r.color : dir === 1 ? '#FFFFFF' : '#000000';
}

export type PhaseTokens = { bg: string; fg: string; muted: string; tint: string };
function phaseTokens(color: string): PhaseTokens {
  const { bg, fg, muted, tint } = phaseInk(color);
  return { bg, fg, muted, tint };
}

/** Design system v2 palette (flat, mirrors `docs/redesign/prototype/kit.js` → `tokens()`). */
export interface PaletteV2 {
  canvas: string;
  surface: string;
  sunken: string;
  line: string;
  text: string;
  text2: string;
  text3: string;
  accent: string;
  onAccent: string;
  accentSoft: string;
  /** True when the chosen accent was adjusted to reach 3:1 against the canvas. */
  accentAdjusted: boolean;
  /** Domain color the accent is too close to (hue < 22°), if any. */
  accentNear: 'water' | 'workout' | null;
  water: string;
  onWater: string;
  waterSoft: string;
  workout: string;
  workoutSoft: string;
  /** Focus (Pomodoro) module. */
  focus: string;
  onFocus: string;
  focusSoft: string;
  success: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  scrim: string;
}

export interface SemanticTokens {
  scheme: ResolvedScheme;
  /** Design system v2. New UI reads from here; the groups below are kept as aliases. */
  c: PaletteV2;
  bg: {
    canvas: string;
    surface: string;
    surfaceElevated: string;
    subtle: string;
  };
  text: {
    primary: string;
    secondary: string;
    muted: string;
    inverse: string;
  };
  border: {
    subtle: string;
    strong: string;
  };
  brand: {
    primary: string;
    onPrimary: string;
    primarySoft: string;
    accent: string;
    onAccent: string;
    accentSoft: string;
  };
  hydration: {
    fill: string;
    onFill: string;
    soft: string;
    track: string;
  };
  timer: {
    prep: PhaseTokens;
    work: PhaseTokens;
    rest: PhaseTokens;
    transition: PhaseTokens;
    done: PhaseTokens;
  };
  status: {
    success: string;
    successSoft: string;
    warning: string;
    warningSoft: string;
    danger: string;
    dangerSoft: string;
  };
}

export interface ThemePreferencesInput {
  paletteId: string;
  customPrimaryHex?: string | null;
  customAccentHex?: string | null;
  customHydrationHex?: string | null;
  timerPrepHex?: string | null;
  timerWorkHex?: string | null;
  timerRestHex?: string | null;
  timerTransitionHex?: string | null;
  timerDoneHex?: string | null;
}

export function buildSemanticTokens(
  scheme: ResolvedScheme,
  prefs: ThemePreferencesInput,
): SemanticTokens {
  const preset =
    PALETTE_PRESETS.find((p) => p.id === prefs.paletteId) ?? PALETTE_PRESETS[0]!;
  const baseBrand = scheme === 'dark' ? preset.dark : preset.light;
  const isHighContrast = preset.id === 'high_contrast';

  const primary =
    prefs.customPrimaryHex && isValidHexColor(prefs.customPrimaryHex)
      ? prefs.customPrimaryHex
      : baseBrand.primary;
  const accent =
    prefs.customAccentHex && isValidHexColor(prefs.customAccentHex)
      ? prefs.customAccentHex
      : baseBrand.accent;
  const hydrationFill =
    prefs.customHydrationHex && isValidHexColor(prefs.customHydrationHex)
      ? prefs.customHydrationHex
      : baseBrand.hydration;

  const prepBg =
    prefs.timerPrepHex && isValidHexColor(prefs.timerPrepHex)
      ? prefs.timerPrepHex
      : DEFAULT_TIMER_PHASE_COLORS.prep;
  const workBg =
    prefs.timerWorkHex && isValidHexColor(prefs.timerWorkHex)
      ? prefs.timerWorkHex
      : DEFAULT_TIMER_PHASE_COLORS.work;
  const restBg =
    prefs.timerRestHex && isValidHexColor(prefs.timerRestHex)
      ? prefs.timerRestHex
      : DEFAULT_TIMER_PHASE_COLORS.rest;
  const transitionBg =
    prefs.timerTransitionHex && isValidHexColor(prefs.timerTransitionHex)
      ? prefs.timerTransitionHex
      : DEFAULT_TIMER_PHASE_COLORS.transition;
  const doneBg =
    prefs.timerDoneHex && isValidHexColor(prefs.timerDoneHex)
      ? prefs.timerDoneHex
      : DEFAULT_TIMER_PHASE_COLORS.done;

  const dark = scheme === 'dark';
  const base = dark
    ? {
        canvas: isHighContrast ? '#000000' : '#0B0F14',
        surface: isHighContrast ? '#0E1116' : '#151A21',
        sunken: '#1C222B',
        line: isHighContrast ? '#3A4452' : '#252C36',
        text: '#EEF1F5',
        text2: isHighContrast ? '#C9D1DB' : '#A2ACB9',
        text3: '#858F9D',
        water: '#2CC6E8',
        workout: '#3DD39A',
        focus: '#A48BFF',
        success: '#3DD39A',
        warning: '#F5B342',
        danger: '#FF6B6B',
      }
    : {
        canvas: isHighContrast ? '#FFFFFF' : '#F6F7F9',
        surface: '#FFFFFF',
        sunken: '#EDEFF3',
        line: isHighContrast ? '#9AA3AF' : '#E3E6EB',
        text: '#101722',
        text2: isHighContrast ? '#2B3542' : '#556070',
        text3: '#626D7B',
        water: '#0E7692',
        workout: '#057B54',
        focus: '#6544D6',
        success: '#057B54',
        warning: '#9E5E02',
        danger: '#C92A2A',
      };
  const water =
    prefs.customHydrationHex && isValidHexColor(prefs.customHydrationHex)
      ? ensureContrast(prefs.customHydrationHex, [base.canvas, base.surface, base.sunken], AA_TEXT)
      : base.water;
  // The accent is also used as text (links, plain buttons), so it must read as text on every surface.
  const v2Accent = ensureContrast(primary, [base.canvas, base.surface, base.sunken], AA_TEXT);
  const c: PaletteV2 = {
    ...base,
    water,
    onWater: getAccessibleOnColor(water),
    waterSoft: withAlpha(water, dark ? 0.2 : 0.12),
    workoutSoft: withAlpha(base.workout, dark ? 0.2 : 0.12),
    onFocus: getAccessibleOnColor(base.focus),
    focusSoft: withAlpha(base.focus, dark ? 0.2 : 0.12),
    warningSoft: withAlpha(base.warning, dark ? 0.16 : 0.12),
    dangerSoft: withAlpha(base.danger, 0.12),
    accent: v2Accent,
    onAccent: getAccessibleOnColor(v2Accent),
    accentSoft: withAlpha(v2Accent, dark ? 0.18 : 0.1),
    accentAdjusted: v2Accent.toLowerCase() !== primary.toLowerCase(),
    accentNear:
      hueDistance(v2Accent, water) < 22
        ? 'water'
        : hueDistance(v2Accent, base.workout) < 22
          ? 'workout'
          : null,
    scrim: 'rgba(0, 0, 0, 0.42)',
  };
  void accent;
  void hydrationFill;

  return {
    scheme,
    c,
    bg: {
      canvas: c.canvas,
      surface: c.surface,
      surfaceElevated: c.surface,
      subtle: c.sunken,
    },
    text: {
      primary: c.text,
      secondary: c.text2,
      muted: c.text3,
      inverse: dark ? c.canvas : '#FFFFFF',
    },
    border: {
      subtle: c.line,
      strong: dark ? '#36404D' : '#C9CED6',
    },
    brand: {
      primary: c.accent,
      onPrimary: c.onAccent,
      primarySoft: c.accentSoft,
      accent: c.workout,
      onAccent: getAccessibleOnColor(c.workout),
      accentSoft: c.workoutSoft,
    },
    hydration: {
      fill: c.water,
      onFill: c.onWater,
      soft: c.waterSoft,
      track: c.sunken,
    },
    timer: {
      prep: phaseTokens(prepBg),
      work: phaseTokens(workBg),
      rest: phaseTokens(restBg),
      transition: phaseTokens(transitionBg),
      done: phaseTokens(doneBg),
    },
    status: {
      success: c.success,
      successSoft: c.workoutSoft,
      warning: c.warning,
      warningSoft: c.warningSoft,
      danger: c.danger,
      dangerSoft: c.dangerSoft,
    },
  };
}
