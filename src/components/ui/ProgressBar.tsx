import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { RADII, SPACING, useTheme } from '../../theme/tokens';

interface ProgressBarProps {
  progress: number;
  label?: string;
}

export function ProgressBar({ progress, label }: ProgressBarProps) {
  const theme = useTheme();
  const clamped = Math.max(0, Math.min(100, Math.round(progress)));

  return (
    <View style={styles.wrap}>
      {label ? (
        <View style={styles.row}>
          <Text style={[styles.label, { color: theme.textMuted }]}>{label}</Text>
          <Text style={[styles.pct, { color: theme.sage }]}>{clamped}%</Text>
        </View>
      ) : null}
      <View style={[styles.track, { backgroundColor: theme.bgElevated }]}>
        <View
          style={[
            styles.fill,
            { backgroundColor: theme.sage, width: `${clamped}%` },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: {
    fontSize: 12,
    fontWeight: '500',
  },
  pct: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  track: {
    height: 7,
    borderRadius: RADII.pill,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: RADII.pill,
  },
});
