import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  Button as ComposeButton,
  Host as ComposeHost,
  SegmentedButton,
  SingleChoiceSegmentedButtonRow,
  Switch as ComposeSwitch,
  Text as ComposeText,
} from '@expo/ui/jetpack-compose';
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

  const containerColor =
    variant === 'primary'
      ? theme.sage
      : variant === 'danger'
        ? theme.danger
        : variant === 'secondary'
          ? theme.bgElevated
          : 'transparent';

  const contentColor =
    variant === 'primary' || variant === 'danger'
      ? theme.onAccent
      : variant === 'secondary'
        ? theme.text
        : theme.sage;

  return (
    <View style={[styles.buttonWrap, style]}>
      <ComposeHost matchContents colorScheme={theme.mode}>
        <ComposeButton
          onClick={isDisabled ? undefined : onPress}
          enabled={!isDisabled}
          colors={{
            containerColor,
            contentColor,
          }}
        >
          <ComposeText>{loading ? 'Working…' : title}</ComposeText>
        </ComposeButton>
      </ComposeHost>
    </View>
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
      <ComposeHost matchContents colorScheme={theme.mode}>
        <ComposeSwitch
          value={value}
          enabled={!disabled}
          onCheckedChange={onValueChange}
          colors={{
            checkedTrackColor: theme.sage,
            checkedThumbColor: theme.onAccent,
          }}
        />
      </ComposeHost>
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
    <ComposeHost matchContents colorScheme={theme.mode} style={styles.fullWidth}>
      <SingleChoiceSegmentedButtonRow>
        {options.map((opt) => (
          <SegmentedButton
            key={opt.value}
            selected={value === opt.value}
            onClick={() => onChange(opt.value)}
            colors={{
              activeContainerColor: theme.sageSoft,
              activeContentColor: theme.sage,
              inactiveContainerColor: theme.card,
              inactiveContentColor: theme.textMuted,
              activeBorderColor: theme.sage,
              inactiveBorderColor: theme.border,
            }}
          >
            <SegmentedButton.Label>
              <ComposeText>{opt.label}</ComposeText>
            </SegmentedButton.Label>
          </SegmentedButton>
        ))}
      </SingleChoiceSegmentedButtonRow>
    </ComposeHost>
  );
}

const styles = StyleSheet.create({
  buttonWrap: {
    alignSelf: 'stretch',
  },
  fullWidth: {
    width: '100%',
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
});
