import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';
import { EditorialCard } from '@ui/Primitives';
import { RADII, SPACING, useTheme } from '@theme/tokens';

export interface LinePoint {
  label: string;
  value: number;
  suffix?: string;
}

export function LineAreaChartCard({
  title,
  subtitle,
  points,
  color,
}: {
  title: string;
  subtitle?: string;
  points: LinePoint[];
  color?: string;
}) {
  const theme = useTheme();
  const strokeColor = color || theme.sage;
  const [selectedIdx, setSelectedIdx] = useState<number>(Math.max(0, points.length - 1));
  const [chartWidth, setChartWidth] = useState(280);

  const height = 128;
  const padX = 12;
  const padY = 14;
  const usableW = Math.max(40, chartWidth - padX * 2);
  const usableH = height - padY * 2;
  const maxVal = Math.max(10, ...points.map((p) => p.value));

  const coords = points.map((pt, i) => {
    const x = points.length <= 1 ? padX + usableW / 2 : padX + (i / (points.length - 1)) * usableW;
    const y = padY + usableH - (pt.value / maxVal) * usableH;
    return { x, y, ...pt };
  });

  let linePath = '';
  let areaPath = '';
  if (coords.length > 0) {
    linePath = coords
      .map((c, i) => {
        if (i === 0) return `M ${c.x} ${c.y}`;
        const prev = coords[i - 1];
        const cx = (prev.x + c.x) / 2;
        return `C ${cx} ${prev.y}, ${cx} ${c.y}, ${c.x} ${c.y}`;
      })
      .join(' ');
    areaPath = `${linePath} L ${coords[coords.length - 1].x} ${height - padY} L ${coords[0].x} ${height - padY} Z`;
  }

  const activePt = coords[selectedIdx] || coords[0];

  return (
    <EditorialCard style={styles.card}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
          {subtitle ? <Text style={[styles.subtitle, { color: theme.textMuted }]}>{subtitle}</Text> : null}
        </View>
        {activePt ? (
          <View style={[styles.badge, { backgroundColor: theme.sageSoft }]}>
            <Text style={[styles.badgeText, { color: strokeColor }]}>
              {activePt.label}: {activePt.value}
              {activePt.suffix ?? ''}
            </Text>
          </View>
        ) : null}
      </View>

      <View onLayout={(e) => setChartWidth(e.nativeEvent.layout.width)}>
        <Svg width={chartWidth} height={height}>
          <Defs>
            <LinearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor={strokeColor} stopOpacity="0.28" />
              <Stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
            </LinearGradient>
          </Defs>

          {[0.25, 0.5, 0.75].map((frac) => (
            <Line
              key={frac}
              x1={padX}
              y1={padY + usableH * frac}
              x2={chartWidth - padX}
              y2={padY + usableH * frac}
              stroke={theme.border}
              strokeDasharray="4 4"
              strokeWidth={1}
            />
          ))}

          {areaPath ? <Path d={areaPath} fill="url(#areaGrad)" /> : null}
          {linePath ? <Path d={linePath} fill="none" stroke={strokeColor} strokeWidth={2.5} /> : null}

          {coords.map((c, idx) => (
            <Circle
              key={`${c.label}-${idx}`}
              cx={c.x}
              cy={c.y}
              r={selectedIdx === idx ? 5.5 : 3.5}
              fill={selectedIdx === idx ? strokeColor : theme.card}
              stroke={strokeColor}
              strokeWidth={2}
            />
          ))}
        </Svg>
      </View>

      <View style={styles.xRow}>
        {points.map((pt, idx) => {
          const active = selectedIdx === idx;
          return (
            <Pressable key={`${pt.label}-${idx}`} onPress={() => setSelectedIdx(idx)} style={styles.xBtn}>
              <Text
                style={[styles.xLabel, { color: active ? strokeColor : theme.textMuted }]}
                numberOfLines={1}
              >
                {pt.label}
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
    gap: SPACING.sm,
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
  xRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  xBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 4,
  },
  xLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
});
