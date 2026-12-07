import React, { useEffect } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useIsDesktopWeb } from '@components/layout/ResponsiveWebShell';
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
  const opacity = useSharedValue(0.45);

  useEffect(() => {
    opacity.value = withRepeat(
      withSequence(
        withTiming(0.88, { duration: 680, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.45, { duration: 680, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      false,
    );
  }, [opacity]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius: radius,
          backgroundColor: theme.bgElevated,
        },
        animatedStyle,
        style,
      ]}
    />
  );
}

export function MetricGridSkeleton() {
  const isDesktopWeb = useIsDesktopWeb();
  return (
    <View style={styles.grid}>
      {[0, 1, 2, 3].map((i) => (
        <View key={i} style={[styles.tile, isDesktopWeb && { flexBasis: '22%', minWidth: 200 }]}>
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
