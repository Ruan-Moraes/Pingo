import * as Localization from 'expo-localization';
import i18n, { changeLanguage } from 'i18next';
import { initReactI18next } from 'react-i18next';
import { enUS } from './locales/en-US';
import { esES } from './locales/es-ES';
import { ptBR } from './locales/pt-BR';

export type SupportedLocale = 'pt-BR' | 'en-US' | 'es-ES';
export type LocaleMode = 'SYSTEM' | SupportedLocale;

export function resolveSystemLocale(): SupportedLocale {
  try {
    const locales = Localization.getLocales();
    const first = locales[0];
    const tag = (first?.languageTag ?? first?.languageCode ?? 'pt-BR').toLowerCase();
    if (tag.startsWith('pt')) return 'pt-BR';
    if (tag.startsWith('es')) return 'es-ES';
    if (tag.startsWith('en')) return 'en-US';
  } catch {
    // Fallback in non-native test env
  }
  return 'pt-BR';
}

export function resolveEffectiveLocale(mode: LocaleMode): SupportedLocale {
  if (mode === 'SYSTEM') return resolveSystemLocale();
  return mode;
}

export const resources = {
  'pt-BR': { translation: ptBR },
  'en-US': { translation: enUS },
  'es-ES': { translation: esES },
} as const;

if (!i18n.isInitialized) {
  // eslint-disable-next-line import/no-named-as-default-member -- i18next's instance API, not React's `use`
  void i18n.use(initReactI18next).init({
    resources,
    lng: resolveSystemLocale(),
    fallbackLng: 'pt-BR',
    interpolation: {
      escapeValue: false,
    },
  });
}

export async function applyAppLocale(mode: LocaleMode): Promise<SupportedLocale> {
  const effective = resolveEffectiveLocale(mode);
  if (i18n.language !== effective) {
    await changeLanguage(effective);
  }
  return effective;
}

export { i18n };
