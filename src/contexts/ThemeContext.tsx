import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform, useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SystemUI from 'expo-system-ui';
import { DARK_PALETTE, LIGHT_PALETTE, type ThemePalette } from '@theme/tokens';

export type ThemePreference = 'system' | 'light' | 'dark';

const THEME_STORAGE_KEY = 'edai.theme.preference';

export interface ThemeContextValue {
  preference: ThemePreference;
  resolvedMode: 'light' | 'dark';
  theme: ThemePalette;
  setPreference: (next: ThemePreference) => Promise<void>;
  isReady: boolean;
}

export const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>('system');
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(THEME_STORAGE_KEY)
      .then((stored) => {
        if (!mounted) return;
        if (stored === 'light' || stored === 'dark' || stored === 'system') {
          setPreferenceState(stored);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setIsReady(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const resolvedMode: 'light' | 'dark' =
    preference === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : preference;

  const theme = resolvedMode === 'dark' ? DARK_PALETTE : LIGHT_PALETTE;

  useEffect(() => {
    if (Platform.OS === 'web') {
      if (typeof document !== 'undefined') {
        document.documentElement.style.colorScheme = resolvedMode;
      }
      return;
    }
    SystemUI.setBackgroundColorAsync(theme.bg).catch(() => {});
  }, [resolvedMode, theme.bg]);

  const setPreference = useCallback(async (next: ThemePreference) => {
    setPreferenceState(next);
    try {
      await AsyncStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage persistence errors on restricted environments.
    }
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      preference,
      resolvedMode,
      theme,
      setPreference,
      isReady,
    }),
    [preference, resolvedMode, theme, setPreference, isReady],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useThemeController(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  const systemScheme = useColorScheme();
  if (ctx) return ctx;
  const resolvedMode: 'light' | 'dark' = systemScheme === 'dark' ? 'dark' : 'light';
  return {
    preference: 'system',
    resolvedMode,
    theme: resolvedMode === 'dark' ? DARK_PALETTE : LIGHT_PALETTE,
    setPreference: async () => {},
    isReady: true,
  };
}
