import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { EditorialCard } from '@ui/Primitives';
import { triggerLayoutTransition } from '@ui/Motion';
import { RADII, SPACING, useTheme } from '@theme/tokens';

export interface VerticalBarDatum {
  label: string;
  value: number;
  maxValue?: number;
  color?: string;
  suffix?: string;
}

export function VerticalBarChartCard({
  title,
  subtitle,
  data,
}: {
  title: string;
  subtitle?: string;
  data: VerticalBarDatum[];
}) {
  const theme = useTheme();
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const maxVal = Math.max(1, ...data.map((d) => d.maxValue ?? d.value));
  const activeItem = selectedIdx !== null ? data[selectedIdx] : null;

  return (
    <EditorialCard style={styles.card}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
          {subtitle ? <Text style={[styles.subtitle, { color: theme.textMuted }]}>{subtitle}</Text> : null}
        </View>
        {activeItem ? (
          <View style={[styles.badge, { backgroundColor: theme.sageSoft }]}>
            <Text style={[styles.badgeText, { color: theme.sage }]}>
              {activeItem.label}: {activeItem.value}
              {activeItem.suffix ?? ''}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.chartRow}>
        {data.map((item, idx) => {
          const denom = item.maxValue ?? maxVal;
          const pct = denom > 0 ? Math.max(6, Math.min(100, Math.round((item.value / denom) * 100))) : 6;
          const isSelected = selectedIdx === idx;
          const barColor = item.color || theme.sage;

          return (
            <Pressable
              key={`${item.label}-${idx}`}
              onPress={() => {
                triggerLayoutTransition();
                setSelectedIdx((prev) => (prev === idx ? null : idx));
              }}
              style={styles.col}
            >
              <Text style={[styles.valText, { color: isSelected ? barColor : theme.textMuted }]}>
                {item.value}
                {item.suffix ?? ''}
              </Text>
              <View style={[styles.track, { backgroundColor: theme.bgElevated }]}>
                <View
                  style={[
                    styles.bar,
                    {
                      height: `${pct}%`,
                      backgroundColor: barColor,
                      opacity: selectedIdx === null || isSelected ? 1 : 0.45,
                    },
                  ]}
                />
              </View>
              <Text
                style={[styles.xLabel, { color: isSelected ? theme.text : theme.textMuted }]}
                numberOfLines={1}
              >
                {item.label}
              </Text>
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.pill,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  chartRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    paddingTop: SPACING.xs,
  },
  col: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  valText: {
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  track: {
    width: '72%',
    maxWidth: 34,
    height: 116,
    borderRadius: RADII.sm,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  bar: {
    width: '100%',
    borderTopLeftRadius: RADII.sm,
    borderTopRightRadius: RADII.sm,
  },
  xLabel: {
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
  },
});
