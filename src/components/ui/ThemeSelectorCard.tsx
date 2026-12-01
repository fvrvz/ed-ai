import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useThemeController } from '../../contexts/ThemeContext';
import { SPACING, useTheme } from '../../theme/tokens';
import { NativeThemeSelector } from './NativeControls';
import { EditorialCard } from './Primitives';

export function ThemeSelectorCard() {
  const theme = useTheme();
  const { preference, resolvedMode, setPreference } = useThemeController();

  return (
    <EditorialCard style={styles.card}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: theme.text }]}>Appearance</Text>
        <Text style={[styles.badge, { color: theme.textMuted }]}>
          Active: {resolvedMode === 'dark' ? 'Dark' : 'Light'}
          {preference === 'system' ? ' (System)' : ''}
        </Text>
      </View>
      <Text style={[styles.subtitle, { color: theme.textMuted }]}>
        Switch between System, Light, and Dark themes using native platform controls.
      </Text>
      <NativeThemeSelector value={preference} onChange={setPreference} />
    </EditorialCard>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: SPACING.md,
    gap: SPACING.xs,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
  },
  badge: {
    fontSize: 12,
  },
  subtitle: {
    fontSize: 12,
    marginBottom: SPACING.xs,
  },
});
