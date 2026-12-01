import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { RADII, SPACING, useTheme } from '../../theme/tokens';
import {
  THEME_OPTIONS,
  type NativeActionButtonProps,
  type NativeSegmentedTabsProps,
  type NativeSwitchProps,
  type NativeThemeSelectorProps,
} from './NativeControls.types';

export type {
  NativeActionButtonProps,
  NativeSegmentedTabsProps,
  NativeSwitchProps,
  NativeThemeSelectorProps,
};

export function NativeActionButton({
  title,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  style,
}: NativeActionButtonProps) {
  const theme = useTheme();
  const isDisabled = disabled || loading;

  const bg =
    variant === 'primary'
      ? theme.sage
      : variant === 'danger'
        ? theme.danger
        : variant === 'secondary'
          ? theme.bgElevated
          : 'transparent';

  const fg =
    variant === 'primary' || variant === 'danger'
      ? theme.onAccent
      : variant === 'secondary'
        ? theme.text
        : theme.sage;

  const borderColor = variant === 'secondary' ? theme.border : 'transparent';

  return (
    <Pressable
      onPress={isDisabled ? undefined : onPress}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: bg,
          borderColor,
          opacity: isDisabled ? 0.5 : pressed ? 0.86 : 1,
        },
        style,
      ]}
    >
      {loading ? <ActivityIndicator size="small" color={fg} /> : null}
      <Text style={[styles.buttonText, { color: fg }]}>{title}</Text>
    </Pressable>
  );
}

export function NativeSwitch({
  label,
  subtitle,
  value,
  onValueChange,
  disabled = false,
}: NativeSwitchProps) {
  const theme = useTheme();

  return (
    <View style={[styles.switchRow, { borderColor: theme.border, backgroundColor: theme.card }]}>
      <View style={styles.switchCopy}>
        <Text style={[styles.switchLabel, { color: theme.text }]}>{label}</Text>
        {subtitle ? (
          <Text style={[styles.switchSubtitle, { color: theme.textMuted }]}>{subtitle}</Text>
        ) : null}
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        trackColor={{ false: theme.borderStrong, true: theme.sage }}
        thumbColor={theme.onAccent}
      />
    </View>
  );
}

export function NativeThemeSelector({ value, onChange }: NativeThemeSelectorProps) {
  return <NativeSegmentedTabs options={THEME_OPTIONS} value={value} onChange={onChange} />;
}

export function NativeSegmentedTabs<T extends string>({
  options,
  value,
  onChange,
}: NativeSegmentedTabsProps<T>) {
  const theme = useTheme();

  return (
    <View
      style={[
        styles.segmentTrack,
        { backgroundColor: theme.bgElevated, borderColor: theme.border },
      ]}
    >
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <Pressable
            key={opt.value}
            onPress={() => onChange(opt.value)}
            style={({ pressed }) => [
              styles.segmentItem,
              active && { backgroundColor: theme.card, borderColor: theme.border },
              pressed && !active && { opacity: 0.75 },
            ]}
          >
            <Text
              style={[
                styles.segmentLabel,
                {
                  fontWeight: active ? '700' : '500',
                  color: active ? theme.sage : theme.textMuted,
                },
              ]}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 46,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
  },
  buttonText: {
    fontSize: 14,
    fontWeight: '600',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
  },
  switchCopy: {
    flex: 1,
  },
  switchLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  switchSubtitle: {
    fontSize: 11,
    marginTop: 2,
  },
  segmentTrack: {
    flexDirection: 'row',
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  segmentItem: {
    flex: 1,
    minHeight: 38,
    borderRadius: RADII.sm,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentLabel: {
    fontSize: 13,
  },
});
