import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@contexts/AuthContext';
import { api } from '@lib/api-client';
import { EditorialCard, ScreenContainer, SectionHeading, StatusBadge } from '@ui/Primitives';
import { MetricTile } from '@components/dashboard/MetricTile';
import { RADII, SPACING, useTheme } from '@theme/tokens';

export const OverviewScreen: React.FC = () => {
  const { user, isAdmin, isTeacher, isSuperAdmin } = useAuth();
  const theme = useTheme();
  const router = useRouter();
  const isStaff = isAdmin || isTeacher || isSuperAdmin;
  const basePath = isStaff ? '/(protected)/(admin)' : '/(protected)/(member)';

  const { data } = useQuery({
    queryKey: ['reports-overview'],
    queryFn: () => api.getReportsOverview(),
  });

  const ov = data?.overview;

  return (
    <ScreenContainer>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <SectionHeading
            title={`Hello, ${user?.firstName || 'Scholar'}`}
            subtitle="Your courses, attendance, and academic progress."
          />
        </View>
        <StatusBadge label={user?.role || 'member'} tone="sage" />
      </View>

      <View style={styles.grid}>
        <MetricTile
          label="Attendance"
          value={`${ov?.attendancePercentage ?? 100}%`}
          icon="calendar-outline"
          tone="accent"
          onPress={() => router.push(`${basePath}/campus` as never)}
        />
        <MetricTile
          label="Active Courses"
          value={ov?.totalCourses ?? 0}
          icon="book-outline"
          tone="teal"
          onPress={() => router.push(`${basePath}/courses` as never)}
        />
        <MetricTile
          label="Open Issues"
          value={ov?.openIssues ?? 0}
          icon="alert-circle-outline"
          tone="amber"
          onPress={() => router.push(`${basePath}/courses` as never)}
        />
        <MetricTile
          label="Quiz Average"
          value={`${ov?.quizAveragePercentage ?? 0}%`}
          icon="sparkles-outline"
          tone="accent"
          onPress={() => router.push(`${basePath}/courses` as never)}
        />
      </View>

      <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>Quick Actions</Text>

      <EditorialCard style={styles.actionRow} onPress={() => router.push(`${basePath}/courses` as never)}>
        <View style={[styles.actionIcon, { backgroundColor: theme.sageSoft }]}>
          <Ionicons name="library-outline" size={18} color={theme.sage} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.actionTitle, { color: theme.text }]}>Open Courses</Text>
          <Text style={[styles.actionSub, { color: theme.textMuted }]}>
            Study assistant, notes, quizzes, and course issues
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={theme.textSubtle} />
      </EditorialCard>

      <EditorialCard style={styles.actionRow} onPress={() => router.push(`${basePath}/campus` as never)}>
        <View style={[styles.actionIcon, { backgroundColor: theme.terracottaSoft }]}>
          <Ionicons name="calendar-clear-outline" size={18} color={theme.terracotta} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.actionTitle, { color: theme.text }]}>Attendance &amp; Leaves</Text>
          <Text style={[styles.actionSub, { color: theme.textMuted }]}>
            {isStaff ? 'Review student leave requests & logs' : 'Request leave and check attendance'}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={theme.textSubtle} />
      </EditorialCard>
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.md,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginTop: SPACING.xs,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  actionIcon: {
    width: 38,
    height: 38,
    borderRadius: RADII.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  actionSub: {
    fontSize: 12,
    marginTop: 2,
  },
});
