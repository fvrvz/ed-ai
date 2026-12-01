import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { EditorialCard } from '../ui/Primitives';
import { RADII, SPACING, useTheme } from '../../theme/tokens';

interface MetricTileProps {
  label: string;
  value: string | number;
  icon: keyof typeof Ionicons.glyphMap;
  tone?: 'accent' | 'teal' | 'amber' | 'neutral';
}

export function MetricTile({ label, value, icon, tone = 'accent' }: MetricTileProps) {
  const theme = useTheme();

  const iconColor =
    tone === 'accent'
      ? theme.sage
      : tone === 'teal'
        ? theme.terracotta
        : tone === 'amber'
          ? theme.amber
          : theme.textMuted;

  const iconBg =
    tone === 'accent'
      ? theme.sageSoft
      : tone === 'teal'
        ? theme.terracottaSoft
        : tone === 'amber'
          ? theme.amberSoft
          : theme.bgElevated;

  return (
    <EditorialCard style={styles.tile}>
      <View style={[styles.iconWrap, { backgroundColor: iconBg }]}>
        <Ionicons name={icon} size={18} color={iconColor} />
      </View>
      <Text style={[styles.value, { color: theme.text }]}>{value}</Text>
      <Text style={[styles.label, { color: theme.textMuted }]} numberOfLines={1}>
        {label}
      </Text>
    </EditorialCard>
  );
}

const styles = StyleSheet.create({
  tile: {
    width: '48%',
    flexGrow: 1,
    gap: SPACING.xs,
    padding: SPACING.md,
  },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: RADII.sm,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  value: {
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
  },
  label: {
    fontSize: 12,
    fontWeight: '500',
  },
});
