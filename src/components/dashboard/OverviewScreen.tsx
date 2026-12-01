import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../../contexts/AuthContext';
import { api } from '../../lib/api-client';
import { EditorialCard, ScreenContainer, SectionHeading, StatusBadge } from '../ui/Primitives';
import { NativeActionButton } from '../ui/NativeControls';
import { ThemeSelectorCard } from '../ui/ThemeSelectorCard';
import { MetricTile } from './MetricTile';
import { SPACING, useTheme } from '../../theme/tokens';

export const OverviewScreen: React.FC = () => {
  const { user, isAdmin, isTeacher, isSuperAdmin, logout } = useAuth();
  const theme = useTheme();
  const isStaff = isAdmin || isTeacher || isSuperAdmin;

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
            subtitle="Course intelligence, attendance, and academic progress."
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
        />
        <MetricTile
          label="Active Courses"
          value={ov?.totalCourses ?? 0}
          icon="book-outline"
          tone="teal"
        />
        <MetricTile
          label="Open Issues"
          value={ov?.openIssues ?? 0}
          icon="alert-circle-outline"
          tone="amber"
        />
        <MetricTile
          label="Quiz Average"
          value={`${ov?.quizAveragePercentage ?? 0}%`}
          icon="sparkles-outline"
          tone="accent"
        />
      </View>

      <ThemeSelectorCard />

      <EditorialCard style={styles.accountCard}>
        <View style={styles.accountRow}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[styles.accountName, { color: theme.text }]}>
              {[user?.firstName, user?.lastName].filter(Boolean).join(' ') || 'EdAI User'}
            </Text>
            <Text style={[styles.accountEmail, { color: theme.textMuted }]} numberOfLines={1}>
              {user?.email} · {isStaff ? 'Staff Workspace' : 'Student Workspace'}
            </Text>
          </View>
        </View>
        <NativeActionButton title="Sign Out" variant="secondary" onPress={logout} />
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
    gap: SPACING.sm,
  },
  accountCard: {
    gap: SPACING.md,
  },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  accountName: {
    fontSize: 15,
    fontWeight: '600',
  },
  accountEmail: {
    fontSize: 12,
  },
});
