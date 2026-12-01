import type { StyleProp, ViewStyle } from 'react-native';
import type { ThemePreference } from '../../contexts/ThemeContext';

export interface NativeActionButtonProps {
  title: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
}

export interface NativeSwitchProps {
  label: string;
  subtitle?: string;
  value: boolean;
  onValueChange: (next: boolean) => void;
  disabled?: boolean;
}

export interface NativeThemeSelectorProps {
  value: ThemePreference;
  onChange: (next: ThemePreference) => void;
}

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

export interface NativeSegmentedTabsProps<T extends string> {
  options: ReadonlyArray<SegmentedOption<T>>;
  value: T;
  onChange: (next: T) => void;
  label?: string;
}

export const THEME_OPTIONS: ReadonlyArray<{ value: ThemePreference; label: string }> = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];
