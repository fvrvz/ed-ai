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
  bg: '#FBF9F5',
  bgElevated: '#F4EFE6',
  card: '#FFFFFF',
  text: '#1C1917',
  textMuted: '#57534E',
  textSubtle: '#78716C',
  border: '#E5DFD3',
  borderStrong: '#D2C9B8',
  sage: '#2D5A47',
  sageSoft: '#E6F0EB',
  terracotta: '#C2593F',
  terracottaSoft: '#FAEAE5',
  amber: '#B45309',
  amberSoft: '#FEF3C7',
  danger: '#B91C1C',
  dangerSoft: '#FEE2E2',
  tabBar: '#FBF9F5',
  inputBg: '#FFFFFF',
  onAccent: '#FFFFFF',
};

export const DARK_PALETTE: ThemePalette = {
  mode: 'dark',
  bg: '#141210',
  bgElevated: '#1E1B18',
  card: '#24201C',
  text: '#F5F2EB',
  textMuted: '#B8B1A6',
  textSubtle: '#8C857B',
  border: '#322D28',
  borderStrong: '#443D36',
  sage: '#4A8B6F',
  sageSoft: 'rgba(74, 139, 111, 0.18)',
  terracotta: '#E07358',
  terracottaSoft: 'rgba(224, 115, 88, 0.18)',
  amber: '#F59E0B',
  amberSoft: 'rgba(245, 158, 11, 0.16)',
  danger: '#EF4444',
  dangerSoft: 'rgba(239, 68, 68, 0.16)',
  tabBar: '#191614',
  inputBg: '#1E1B18',
  onAccent: '#FFFFFF',
};

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const RADII = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
} as const;

export const TYPOGRAPHY = {
  serif: Platform.select({
    ios: 'Georgia',
    android: 'serif',
    default: 'Georgia, serif',
  }),
  mono: Platform.select({
    ios: 'Menlo',
    android: 'monospace',
    default: 'monospace',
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
    default: {},
  });
}

export function useTheme(): ThemePalette {
  const scheme = useColorScheme();
  return scheme === 'dark' ? DARK_PALETTE : LIGHT_PALETTE;
}
