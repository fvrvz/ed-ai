import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useIsDesktopWeb } from '@components/layout/ResponsiveWebShell';
import { EditorialCard } from '@ui/Primitives';
import { RADII, SPACING, useTheme } from '@theme/tokens';

interface MetricTileProps {
  label: string;
  value: string | number;
  icon: keyof typeof Ionicons.glyphMap;
  tone?: 'accent' | 'teal' | 'amber' | 'neutral';
  onPress?: () => void;
}

export function MetricTile({ label, value, icon, tone = 'accent', onPress }: MetricTileProps) {
  const theme = useTheme();
  const isDesktopWeb = useIsDesktopWeb();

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
    <EditorialCard
      style={[
        styles.tile,
        isDesktopWeb && { flexBasis: '22%', minWidth: 200 },
      ]}
      onPress={onPress}
    >
      <View style={styles.topRow}>
        <View style={[styles.iconWrap, { backgroundColor: iconBg }]}>
          <Ionicons name={icon} size={18} color={iconColor} />
        </View>
        {onPress ? <Ionicons name="chevron-forward" size={16} color={theme.textSubtle} /> : null}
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
    flexBasis: '47%',
    flexGrow: 1,
    gap: SPACING.xs,
    padding: SPACING.lg,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.xs,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: RADII.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  value: {
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: -0.6,
    fontVariant: ['tabular-nums'],
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
  },
});
