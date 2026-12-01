import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View, type ViewStyle } from 'react-native';
import { RADII, SPACING, useTheme } from '@theme/tokens';

export function SkeletonBox({
  width = '100%',
  height = 16,
  radius = RADII.md,
  style,
}: {
  width?: number | `${number}%`;
  height?: number;
  radius?: number;
  style?: ViewStyle;
}) {
  const theme = useTheme();
  const opacity = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.9, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.45, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius: radius,
          backgroundColor: theme.bgElevated,
          opacity,
        },
        style,
      ]}
    />
  );
}

export function MetricGridSkeleton() {
  return (
    <View style={styles.grid}>
      {[0, 1, 2, 3].map((i) => (
        <View key={i} style={styles.tile}>
          <SkeletonBox width={36} height={36} radius={RADII.sm} />
          <SkeletonBox width="55%" height={26} radius={RADII.sm} />
          <SkeletonBox width="70%" height={12} radius={RADII.sm} />
        </View>
      ))}
    </View>
  );
}

export function ListSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <View style={styles.list}>
      {Array.from({ length: rows }).map((_, i) => (
        <SkeletonBox key={i} height={68} radius={RADII.lg} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.md,
  },
  tile: {
    flexBasis: '47%',
    flexGrow: 1,
    gap: SPACING.sm,
    paddingVertical: SPACING.sm,
  },
  list: {
    gap: SPACING.md,
  },
});
