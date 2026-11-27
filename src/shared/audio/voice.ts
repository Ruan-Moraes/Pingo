/**
 * Pure helpers for the spoken coach: voice ranking, rate calibration and text normalization.
 * Kept free of native imports so they can be unit-tested.
 */

export interface VoiceLike {
  identifier: string;
  name: string;
  language: string;
  quality: string;
}

const norm = (l: string) => l.replace('_', '-').toLowerCase();

/**
 * iOS novelty / legacy voices that sound robotic or silly (Eloquence "Grandpa", "Bad News", "Bells"...).
 * Android network voices need internet, so they are filtered earlier.
 */
const NOVELTY = /(eloquence|speech\.synthesis\.voice|com\.apple\.voice\.super-compact)/i;

/** Higher is better. Exact locale > same language; premium > enhanced > default; offline > network. */
export function scoreVoice(v: VoiceLike, locale: string): number {
  const want = norm(locale);
  const lang = norm(v.language);
  const id = v.identifier.toLowerCase();
  if (!lang.startsWith(want.slice(0, 2))) return -1;
  if (NOVELTY.test(id)) return 0;
  let s = 10;
  if (lang === want) s += 40;
  if (id.includes('premium')) s += 30;
  else if (v.quality === 'Enhanced' || id.includes('enhanced')) s += 20;
  if (id.includes('compact')) s -= 5;
  if (id.includes('-local')) s += 4;
  if (id.includes('-network')) s -= 15;
  return s;
}

export function rankVoices<T extends VoiceLike>(voices: T[], locale: string): T[] {
  return voices
    .map((v) => ({ v, s: scoreVoice(v, locale) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.v.name.localeCompare(b.v.name))
    .map((x) => x.v);
}

/**
 * The setting is a user-facing multiplier (0.8 · 1.0 · 1.2 · 1.5). Engines speak "1.0" faster than a coach
 * should, so it is scaled to a calmer, clearer pace. iOS multiplies by AVSpeechUtteranceDefaultSpeechRate.
 */
export function engineRate(userRate: number, platform: string): number {
  const base = platform === 'android' ? 0.86 : 0.9;
  return Math.max(0.4, Math.min(1.4, userRate * base));
}

const WORDS: Record<string, { by: string; sec: [string, string]; min: [string, string]; and: string; h: [string, string] }> = {
  pt: { by: 'por', sec: ['segundo', 'segundos'], min: ['minuto', 'minutos'], and: 'e', h: ['hora', 'horas'] },
  es: { by: 'por', sec: ['segundo', 'segundos'], min: ['minuto', 'minutos'], and: 'y', h: ['hora', 'horas'] },
  en: { by: 'by', sec: ['second', 'seconds'], min: ['minute', 'minutes'], and: 'and', h: ['hour', 'hours'] },
};

const plural = (n: number, w: [string, string]) => `${n} ${n === 1 ? w[0] : w[1]}`;

/**
 * Turns UI strings into something a TTS engine pronounces well:
 * "Tabata 8 × 0:20 / 0:10 · Bloco" → "Tabata 8 por 20 segundos, 10 segundos, Bloco."
 */
export function speakable(text: string, locale: string): string {
  const w = WORDS[locale.slice(0, 2).toLowerCase()] ?? WORDS.en!;
  let s = text;
  // Emoji and pictographs are read aloud as their names on some engines.
  s = s.replace(/[\p{Extended_Pictographic}\u{FE0F}]/gu, '');
  // m:ss durations.
  s = s.replace(/\b(\d{1,2}):([0-5]\d)\b/g, (_, m: string, sec: string) => {
    const mi = Number(m);
    const se = Number(sec);
    if (!mi) return plural(se, w.sec);
    if (!se) return plural(mi, w.min);
    return `${plural(mi, w.min)} ${w.and} ${plural(se, w.sec)}`;
  });
  // Unit abbreviations.
  s = s.replace(/\b(\d+)\s?min\b/gi, (_, n: string) => plural(Number(n), w.min));
  s = s.replace(/\b(\d+)\s?s\b/g, (_, n: string) => plural(Number(n), w.sec));
  s = s.replace(/\b(\d+)\s?h\b/g, (_, n: string) => plural(Number(n), w.h));
  s = s.replace(/(?<=\d)\s*[×x]\s*(?=\d)/g, ` ${w.by} `);
  // Separators become short pauses.
  s = s.replace(/\s*[·•|/–—]\s*/g, ', ');
  // SHOUTED words (≥5 letters) are spelled letter by letter by some engines; acronyms (HIIT, EMOM) are kept.
  s = s.replace(/\b\p{Lu}{5,}\b/gu, (m) => m.charAt(0) + m.slice(1).toLowerCase());
  s = s.replace(/\s{2,}/g, ' ').replace(/\s+([,.!?])/g, '$1').replace(/,\s*,/g, ',').trim();
  s = s.replace(/[,:;]+$/, '').trim();
  // A final period gives a natural falling intonation instead of a clipped stop.
  if (s && !/[.!?…]$/.test(s) && !/^\d+$/.test(s)) s += '.';
  return s;
}
