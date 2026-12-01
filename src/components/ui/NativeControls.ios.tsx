import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  Host as SwiftHost,
  Picker as SwiftPicker,
  Text as SwiftText,
  Toggle as SwiftToggle,
} from '@expo/ui/swift-ui';
import { disabled as disabledMod, frame, pickerStyle, tag, tint } from '@expo/ui/swift-ui/modifiers';
import type { ThemePreference } from '@contexts/ThemeContext';
import { RADII, SPACING, useTheme } from '@theme/tokens';
import { AppButton } from '@ui/Primitives';
import {
  THEME_OPTIONS,
  type NativeActionButtonProps,
  type NativeSegmentedTabsProps,
  type NativeSwitchProps,
  type NativeThemeSelectorProps,
} from '@ui/NativeControls.types';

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
  return (
    <AppButton
      label={title}
      onPress={onPress}
      variant={variant}
      disabled={disabled}
      loading={loading}
      style={style as never}
    />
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
      <SwiftHost matchContents colorScheme={theme.mode}>
        <SwiftToggle
          isOn={value}
          onIsOnChange={onValueChange}
          modifiers={[tint(theme.sage), disabledMod(disabled)]}
        />
      </SwiftHost>
    </View>
  );
}

export function NativeThemeSelector({ value, onChange }: NativeThemeSelectorProps) {
  return (
    <NativeSegmentedTabs
      label="Appearance"
      options={THEME_OPTIONS}
      value={value}
      onChange={onChange}
    />
  );
}

export function NativeSegmentedTabs<T extends string>({
  options,
  value,
  onChange,
  label = 'Section',
}: NativeSegmentedTabsProps<T>) {
  const theme = useTheme();

  return (
    <SwiftHost matchContents={{ vertical: true }} colorScheme={theme.mode} style={styles.fullWidth}>
      <SwiftPicker<T>
        label={label}
        selection={value}
        onSelectionChange={(next) => {
          if (options.some((o) => o.value === next)) {
            onChange(next);
          }
        }}
        modifiers={[pickerStyle('segmented'), tint(theme.sage), frame({ maxWidth: Infinity })]}
      >
        {options.map((opt) => (
          <SwiftText key={opt.value} modifiers={[tag(opt.value)]}>
            {opt.label}
          </SwiftText>
        ))}
      </SwiftPicker>
    </SwiftHost>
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
