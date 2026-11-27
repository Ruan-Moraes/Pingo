import { useMemo } from 'react';
import { useHydroTempoStore } from '@/app/store/useHydroTempoStore';
import { formatVolume, type VolumeUnit } from './units';
import { formatDate } from '@/shared/lib/dateFormat';

/**
 * Display formatting for the v2 UI.
 * In ml mode, amounts from 1 000 ml show in liters ("1,52 L"), as in the prototype.
 */
export function formatVolumeSmart(ml: number, unit: VolumeUnit, locale: string): string {
  if (unit === 'ml' && Math.abs(ml) >= 1000) return formatVolume(ml, 'L', locale);
  return formatVolume(ml, unit, locale);
}

export function useFormat() {
  const unit = useHydroTempoStore((s) => s.settings.volumeUnit);
  const locale = useHydroTempoStore((s) => s.effectiveLocale);
  return useMemo(() => {
    const time = (d: Date) => formatDate(d, locale, { hour: '2-digit', minute: '2-digit' });
    return {
      locale,
      unit,
      vol: (ml: number) => formatVolumeSmart(ml, unit, locale),
      time,
      /** "Quarta, 25 de novembro" */
      longDate: (d: Date) => {
        const wd = formatDate(d, locale, { weekday: 'long' }).split('-')[0] ?? '';
        const rest = formatDate(d, locale, { day: 'numeric', month: 'long' });
        return `${wd.charAt(0).toUpperCase()}${wd.slice(1)}, ${rest}`;
      },
      shortDate: (d: Date) => formatDate(d, locale, { day: 'numeric', month: 'short' }),
      mmss: (sec: number) => {
        const s = Math.max(0, Math.round(sec));
        return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      },
      human: (sec: number) => {
        if (sec > 0 && sec < 60) return `${Math.round(sec)} s`;
        const m = Math.round(sec / 60);
        return m < 60 ? `${m} min` : m % 60 === 0 ? `${m / 60} h` : `${Math.floor(m / 60)} h ${m % 60} min`;
      },
    };
  }, [unit, locale]);
}
