import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { api } from '@lib/api-client';
import { VerticalBarChartCard } from '@components/analytics/VerticalBarChartCard';
import { LineAreaChartCard } from '@components/analytics/LineAreaChartCard';
import { ListSkeleton } from '@ui/Skeleton';
import { useIsDesktopWeb } from '@components/layout/ResponsiveWebShell';
import { RADII, SPACING, useTheme } from '@theme/tokens';

export function InstitutionDashboardSection() {
  const theme = useTheme();
  const isDesktopWeb = useIsDesktopWeb();
  const [selectedGroupId, setSelectedGroupId] = useState<string>('');

  const orgQuery = useQuery({
    queryKey: ['org-units'],
    queryFn: () => api.listOrgUnits(),
  });

  const analyticsQuery = useQuery({
    queryKey: ['institution-analytics', selectedGroupId],
    queryFn: () => api.getInstitutionAnalytics(selectedGroupId || undefined),
  });

  const units = orgQuery.data?.units || [];
  const data = analyticsQuery.data;

  return (
    <View style={styles.wrap}>
      <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>
        Institution Insights
      </Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
        <Pressable
          onPress={() => setSelectedGroupId('')}
          style={[
            styles.chip,
            {
              backgroundColor: selectedGroupId === '' ? theme.sage : theme.card,
              borderColor: selectedGroupId === '' ? theme.sage : theme.border,
            },
          ]}
        >
          <Text style={[styles.chipText, { color: selectedGroupId === '' ? '#FFFFFF' : theme.text }]}>
            All Institution
          </Text>
        </Pressable>

        {units.map((u) => {
          const active = selectedGroupId === u.id;
          return (
            <Pressable
              key={u.id}
              onPress={() => setSelectedGroupId(u.id)}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? theme.sage : theme.card,
                  borderColor: active ? theme.sage : theme.border,
                },
              ]}
            >
              <Text style={[styles.chipText, { color: active ? '#FFFFFF' : theme.text }]}>
                {u.name}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {analyticsQuery.isLoading || !data ? (
        <ListSkeleton rows={2} />
      ) : (
        <View style={isDesktopWeb ? styles.chartsRow : { gap: SPACING.md }}>
          <View style={isDesktopWeb ? { flex: 1 } : undefined}>
            <VerticalBarChartCard
              title="Attendance & Leave Columns"
              subtitle={`${data.summary.activeStudents} active students · ${data.summary.totalStaff} staff · ${data.summary.disabledStudents} disabled`}
              data={[
                {
                  label: 'Present',
                  value: data.attendanceBreakdown.present,
                  maxValue: Math.max(1, data.attendanceBreakdown.total),
                  color: theme.terracotta,
                },
                {
                  label: 'Absent',
                  value: data.attendanceBreakdown.absent,
                  maxValue: Math.max(1, data.attendanceBreakdown.total),
                  color: theme.danger,
                },
                {
                  label: 'Late',
                  value: data.attendanceBreakdown.late,
                  maxValue: Math.max(1, data.attendanceBreakdown.total),
                  color: theme.amber,
                },
                {
                  label: 'Approved',
                  value: data.leaveBreakdown.approved,
                  maxValue: Math.max(1, data.leaveBreakdown.total),
                  color: theme.sage,
                },
                {
                  label: 'Pending',
                  value: data.leaveBreakdown.pending,
                  maxValue: Math.max(1, data.leaveBreakdown.total),
                  color: theme.textMuted,
                },
              ]}
            />
          </View>

          {data.unitStats.length > 0 && !selectedGroupId ? (
            <View style={isDesktopWeb ? { flex: 1 } : undefined}>
              <LineAreaChartCard
                title="Unit Attendance Trend"
                subtitle="Tap any unit below to inspect its rate"
                color={theme.sage}
                points={data.unitStats.map((u) => ({
                  label: u.name.slice(0, 8),
                  value: u.attendanceRate,
                  suffix: '%',
                }))}
              />
            </View>
          ) : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: SPACING.md,
  },
  chartsRow: {
    flexDirection: 'row',
    gap: SPACING.md,
    alignItems: 'stretch',
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.7,
  },
  filterRow: {
    gap: SPACING.sm,
    paddingVertical: 2,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
  },
});
