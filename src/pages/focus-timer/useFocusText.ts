import { useTranslation } from 'react-i18next';
import type { FocusPhaseKind } from '@/entities/focus';

/** `mm:ss` for the big clock, rounding up so it never shows 0:00 while time is left. */
export function clock(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function usePhaseLabel() {
  const { t } = useTranslation();
  return (p: FocusPhaseKind) => t(`ui.focus.phase.${p}`);
}
