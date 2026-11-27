import React, { createContext, useContext, useMemo } from 'react';
import { useColorScheme } from 'react-native';
import {
  buildSemanticTokens,
  type ResolvedScheme,
  type SemanticTokens,
  type ThemeMode,
  type ThemePreferencesInput,
} from './tokens';

interface ThemeContextValue {
  tokens: SemanticTokens;
  scheme: ResolvedScheme;
}

const defaultTokens = buildSemanticTokens('dark', { paletteId: 'hydro_cobalt' });

const ThemeContext = createContext<ThemeContextValue>({
  tokens: defaultTokens,
  scheme: 'dark',
});

interface ThemeProviderProps {
  themeMode: ThemeMode;
  preferences: ThemePreferencesInput;
  children: React.ReactNode;
}

export function AppThemeProvider({
  themeMode,
  preferences,
  children,
}: ThemeProviderProps) {
  const systemScheme = useColorScheme();

  const resolvedScheme: ResolvedScheme = useMemo(() => {
    if (themeMode === 'LIGHT') return 'light';
    if (themeMode === 'DARK') return 'dark';
    return systemScheme === 'light' ? 'light' : 'dark';
  }, [themeMode, systemScheme]);

  const tokens = useMemo(
    () => buildSemanticTokens(resolvedScheme, preferences),
    [resolvedScheme, preferences],
  );

  const value = useMemo(() => ({ tokens, scheme: resolvedScheme }), [tokens, resolvedScheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
