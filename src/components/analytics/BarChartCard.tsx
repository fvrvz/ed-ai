import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { EditorialCard } from '@ui/Primitives';
import { triggerLayoutTransition } from '@ui/Motion';
import { RADII, SPACING, useTheme } from '@theme/tokens';

export interface BarDatum {
  label: string;
  value: number;
  maxValue?: number;
  color: string;
  suffix?: string;
  detail?: string;
}

export function BarChartCard({
  title,
  subtitle,
  data,
}: {
  title: string;
  subtitle?: string;
  data: BarDatum[];
}) {
  const theme = useTheme();
  const [selectedLabel, setSelectedLabel] = useState<string | null>(null);
  const maxVal = Math.max(1, ...data.map((d) => d.maxValue ?? d.value));

  return (
    <EditorialCard style={styles.card}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
        {subtitle ? <Text style={[styles.subtitle, { color: theme.textMuted }]}>{subtitle}</Text> : null}
      </View>

      <View style={styles.bars}>
        {data.map((item) => {
          const denominator = item.maxValue ?? maxVal;
          const pct = denominator > 0 ? Math.min(100, Math.round((item.value / denominator) * 100)) : 0;
          const isSelected = selectedLabel === item.label;

          return (
            <Pressable
              key={item.label}
              onPress={() => {
                triggerLayoutTransition();
                setSelectedLabel((prev) => (prev === item.label ? null : item.label));
              }}
              style={[
                styles.barRow,
                isSelected && {
                  backgroundColor: theme.bgElevated,
                  borderRadius: RADII.md,
                  padding: SPACING.sm,
                },
              ]}
            >
              <View style={styles.labelRow}>
                <Text style={[styles.barLabel, { color: theme.text }]} numberOfLines={1}>
                  {item.label}
                </Text>
                <Text style={[styles.barVal, { color: isSelected ? item.color : theme.textMuted }]}>
                  {item.value}
                  {item.suffix ?? ''}
                </Text>
              </View>
              <View style={[styles.track, { backgroundColor: theme.bgElevated }]}>
                <View style={[styles.fill, { width: `${pct}%`, backgroundColor: item.color }]} />
              </View>
              {isSelected ? (
                <Text style={[styles.detailText, { color: theme.textMuted }]}>
                  {item.detail || `${pct}% of ${denominator}${item.suffix ?? ''}`}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </EditorialCard>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: SPACING.md,
  },
  header: {
    gap: 2,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 12,
  },
  bars: {
    gap: SPACING.sm + 2,
  },
  barRow: {
    gap: 5,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  barLabel: {
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  barVal: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  track: {
    height: 9,
    borderRadius: RADII.pill,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: RADII.pill,
  },
  detailText: {
    fontSize: 11,
    marginTop: 2,
  },
});
