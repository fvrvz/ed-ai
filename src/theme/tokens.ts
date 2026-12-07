import React from 'react';
import { Platform, useColorScheme } from 'react-native';

export interface ThemePalette {
  mode: 'light' | 'dark';
  bg: string;
  bgElevated: string;
  card: string;
  text: string;
  textMuted: string;
  textSubtle: string;
  border: string;
  borderStrong: string;
  sage: string;
  sageSoft: string;
  terracotta: string;
  terracottaSoft: string;
  amber: string;
  amberSoft: string;
  danger: string;
  dangerSoft: string;
  tabBar: string;
  inputBg: string;
  onAccent: string;
}

export const LIGHT_PALETTE: ThemePalette = {
  mode: 'light',
  bg: '#F7F8FA',
  bgElevated: '#EEF0F4',
  card: '#FFFFFF',
  text: '#0F172A',
  textMuted: '#475569',
  textSubtle: '#64748B',
  border: '#E2E8F0',
  borderStrong: '#CBD5E1',
  sage: '#3B5BDB',
  sageSoft: '#EEF2FF',
  terracotta: '#0D9488',
  terracottaSoft: '#CCFBF1',
  amber: '#D97706',
  amberSoft: '#FEF3C7',
  danger: '#DC2626',
  dangerSoft: '#FEE2E2',
  tabBar: '#FFFFFF',
  inputBg: '#F8FAFC',
  onAccent: '#FFFFFF',
};

export const DARK_PALETTE: ThemePalette = {
  mode: 'dark',
  bg: '#090A0D',
  bgElevated: '#13151B',
  card: '#14161C',
  text: '#F8FAFC',
  textMuted: '#94A3B8',
  textSubtle: '#64748B',
  border: 'rgba(255, 255, 255, 0.08)',
  borderStrong: 'rgba(255, 255, 255, 0.14)',
  sage: '#6366F1',
  sageSoft: 'rgba(99, 102, 241, 0.16)',
  terracotta: '#2DD4BF',
  terracottaSoft: 'rgba(45, 212, 191, 0.14)',
  amber: '#F59E0B',
  amberSoft: 'rgba(245, 158, 11, 0.14)',
  danger: '#F87171',
  dangerSoft: 'rgba(248, 113, 113, 0.14)',
  tabBar: '#0E1015',
  inputBg: '#13151B',
  onAccent: '#FFFFFF',
};

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 32,
} as const;

export const RADII = {
  sm: 10,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
} as const;

export const TYPOGRAPHY = {
  serif: Platform.select({
    ios: 'System',
    android: 'sans-serif-medium',
    default: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  }),
  mono: Platform.select({
    ios: 'Menlo',
    android: 'monospace',
    default: 'ui-monospace, SFMono-Regular, Menlo, monospace',
  }),
} as const;

export function cardShadow(mode: 'light' | 'dark') {
  return Platform.select({
    ios: {
      shadowColor: '#1C1917',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: mode === 'light' ? 0.06 : 0.25,
      shadowRadius: 14,
    },
    android: {
      elevation: mode === 'light' ? 2 : 4,
    },
    default: {
      boxShadow:
        mode === 'light'
          ? '0 4px 18px rgba(15, 23, 42, 0.06)'
          : '0 8px 24px rgba(0, 0, 0, 0.35)',
    },
  });
}

export function useTheme(): ThemePalette {
  const { ThemeContext } = require('@contexts/ThemeContext') as typeof import('../contexts/ThemeContext');
  const ctx = React.useContext(ThemeContext);
  const scheme = useColorScheme();
  if (ctx) return ctx.theme;
  return scheme === 'dark' ? DARK_PALETTE : LIGHT_PALETTE;
}
