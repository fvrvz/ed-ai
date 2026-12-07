import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@contexts/AuthContext';
import { api } from '@lib/api-client';
import { EditorialCard, ScreenContainer } from '@ui/Primitives';
import { FadeInView } from '@ui/Motion';
import { MetricGridSkeleton } from '@ui/Skeleton';
import { MetricTile } from '@components/dashboard/MetricTile';
import { VerticalBarChartCard } from '@components/analytics/VerticalBarChartCard';
import { LineAreaChartCard } from '@components/analytics/LineAreaChartCard';
import { InstitutionDashboardSection } from '@components/analytics/InstitutionDashboardSection';
import { UserMenuButton } from '@components/navigation/UserMenuButton';
import { useIsDesktopWeb } from '@components/layout/ResponsiveWebShell';
import { RADII, SPACING, useTheme } from '@theme/tokens';

export const OverviewScreen: React.FC = () => {
  const { user, isAdmin, isTeacher, isSuperAdmin, hasPermission } = useAuth();
  const theme = useTheme();
  const router = useRouter();
  const isDesktopWeb = useIsDesktopWeb();
  const isStaff = isAdmin || isTeacher || isSuperAdmin;
  const basePath = isStaff ? '/(protected)/(admin)' : '/(protected)/(member)';

  const { data, isLoading } = useQuery({
    queryKey: ['reports-overview'],
    queryFn: () => api.getReportsOverview(),
  });

  const childrenQuery = useQuery({
    queryKey: ['parent-children'],
    queryFn: () => api.getParentChildren(),
    enabled: user?.role === 'parent',
  });

  const ov = data?.overview;
  const attendance = ov?.attendancePercentage ?? 100;

  const quickActions: Array<{
    title: string;
    subtitle: string;
    icon: keyof typeof Ionicons.glyphMap;
    iconBg: string;
    iconColor: string;
    route: string;
  }> = [
    {
      title: 'Courses & Study Assistant',
      subtitle: 'Notes, practice quizzes, and Q&A',
      icon: 'library-outline',
      iconBg: theme.sageSoft,
      iconColor: theme.sage,
      route: `${basePath}/courses`,
    },
    {
      title: 'Campus & Leaves',
      subtitle: isStaff ? 'Review student leave requests & logs' : 'Request leave and track attendance',
      icon: 'calendar-clear-outline',
      iconBg: theme.terracottaSoft,
      iconColor: theme.terracotta,
      route: `${basePath}/campus`,
    },
    ...(isStaff
      ? [
          {
            title: isAdmin || isSuperAdmin ? 'People & Onboarding' : 'Students',
            subtitle:
              isAdmin || isSuperAdmin
                ? 'Manage faculty, students, and invites'
                : 'Add students and view class directory',
            icon: 'people-outline' as const,
            iconBg: theme.amberSoft,
            iconColor: theme.amber,
            route: '/(protected)/people',
          },
          ...(isAdmin || isSuperAdmin
            ? [
                {
                  title: 'Organization & Heads',
                  subtitle: 'Classes, departments & delegated permissions',
                  icon: 'git-network-outline' as const,
                  iconBg: theme.sageSoft,
                  iconColor: theme.sage,
                  route: '/(protected)/organization',
                },
              ]
            : []),
          ...(hasPermission('view_audit_logs')
            ? [
                {
                  title: 'Audit History',
                  subtitle: 'Critical changes across students & courses',
                  icon: 'time-outline' as const,
                  iconBg: theme.terracottaSoft,
                  iconColor: theme.terracotta,
                  route: '/(protected)/audit-logs',
                },
              ]
            : []),
        ]
      : []),
  ];

  return (
    <ScreenContainer safeBottom={false}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.eyebrow, { color: theme.textMuted }]}>
            {isStaff ? 'Faculty Workspace' : 'Student Workspace'}
          </Text>
          <Text style={[styles.greeting, { color: theme.text }]}>
            Hello, {user?.firstName || 'Scholar'}
          </Text>
        </View>
        {!isDesktopWeb ? <UserMenuButton /> : null}
      </View>

      <FadeInView delay={40}>
        <Pressable
          onPress={() => router.push(`${basePath}/courses` as never)}
          style={({ pressed }) => [
            styles.heroCard,
            { backgroundColor: theme.mode === 'dark' ? '#1E2433' : '#0F172A' },
            pressed && { opacity: 0.94, transform: [{ scale: 0.99 }] },
          ]}
        >
          <View style={styles.heroTop}>
            <View style={styles.heroPill}>
              <Ionicons name="sparkles" size={12} color="#A5B4FC" />
              <Text style={styles.heroPillText}>Academic Pulse</Text>
            </View>
            <Ionicons name="arrow-forward-circle-outline" size={22} color="#CBD5E1" />
          </View>
          <Text style={styles.heroMetric}>{attendance}% Attendance</Text>
          <Text style={styles.heroSub}>
            {ov?.totalCourses ?? 0} active courses · {ov?.openIssues ?? 0} open questions
          </Text>
          <View style={styles.heroTrack}>
            <View style={[styles.heroFill, { width: `${Math.min(100, attendance)}%` }]} />
          </View>
        </Pressable>
      </FadeInView>

      {isLoading ? (
        <MetricGridSkeleton />
      ) : (
        <View style={styles.grid}>
          <MetricTile
            label="Attendance"
            value={`${attendance}%`}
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
            icon="trophy-outline"
            tone="accent"
            onPress={() => router.push(`${basePath}/courses` as never)}
          />
        </View>
      )}

      <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>Workspace</Text>

      {isDesktopWeb ? (
        <View style={styles.desktopActionsGrid}>
          {quickActions.map((item) => (
            <EditorialCard
              key={item.title}
              onPress={() => router.push(item.route as never)}
              style={styles.desktopActionCard}
            >
              <View style={[styles.actionIcon, { backgroundColor: item.iconBg }]}>
                <Ionicons name={item.icon} size={18} color={item.iconColor} />
              </View>
              <Text style={[styles.actionTitle, { color: theme.text }]}>{item.title}</Text>
              <Text style={[styles.actionSub, { color: theme.textMuted }]} numberOfLines={2}>
                {item.subtitle}
              </Text>
            </EditorialCard>
          ))}
        </View>
      ) : (
        <EditorialCard style={styles.groupedCard}>
          {quickActions.map((item, idx) => (
            <Pressable
              key={item.title}
              onPress={() => router.push(item.route as never)}
              style={({ pressed }) => [
                styles.listRow,
                idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
                pressed && { backgroundColor: theme.bgElevated },
              ]}
            >
              <View style={[styles.actionIcon, { backgroundColor: item.iconBg }]}>
                <Ionicons name={item.icon} size={18} color={item.iconColor} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.actionTitle, { color: theme.text }]}>{item.title}</Text>
                <Text style={[styles.actionSub, { color: theme.textMuted }]} numberOfLines={1}>
                  {item.subtitle}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.textSubtle} />
            </Pressable>
          ))}
        </EditorialCard>
      )}

      {isStaff ? (
        <FadeInView delay={120}>
          <InstitutionDashboardSection />
        </FadeInView>
      ) : (
        <FadeInView delay={120}>
          <View style={isDesktopWeb ? styles.chartsRow : { gap: SPACING.md }}>
            <View style={isDesktopWeb ? { flex: 1 } : undefined}>
              <VerticalBarChartCard
                title="Academic Snapshot"
                subtitle="Tap a column to inspect"
                data={[
                  { label: 'Attend', value: attendance, maxValue: 100, color: theme.sage, suffix: '%' },
                  {
                    label: 'Quiz Avg',
                    value: ov?.quizAveragePercentage ?? 0,
                    maxValue: 100,
                    color: theme.terracotta,
                    suffix: '%',
                  },
                  {
                    label: 'Courses',
                    value: ov?.totalCourses ?? 0,
                    maxValue: Math.max(5, ov?.totalCourses ?? 1),
                    color: theme.amber,
                  },
                  {
                    label: 'Issues',
                    value: ov?.openIssues ?? 0,
                    maxValue: Math.max(5, ov?.openIssues ?? 1),
                    color: theme.danger,
                  },
                ]}
              />
            </View>
            <View style={isDesktopWeb ? { flex: 1 } : undefined}>
              <LineAreaChartCard
                title="Performance Curve"
                subtitle="Attendance vs. Quiz readiness"
                color={theme.terracotta}
                points={[
                  { label: 'Attend', value: attendance, suffix: '%' },
                  { label: 'Quiz', value: ov?.quizAveragePercentage ?? 0, suffix: '%' },
                  { label: 'Courses', value: Math.min(100, (ov?.totalCourses ?? 0) * 20), suffix: '%' },
                ]}
              />
            </View>
          </View>
        </FadeInView>
      )}

      {user?.role === 'parent' && (childrenQuery.data?.children || []).length > 0 ? (
        <>
          <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>Linked Students</Text>
          <EditorialCard style={styles.groupedCard}>
            {(childrenQuery.data?.children || []).map((ch, idx) => (
              <View
                key={ch.id}
                style={[
                  styles.listRow,
                  idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
                ]}
              >
                <View style={[styles.actionIcon, { backgroundColor: theme.sageSoft }]}>
                  <Ionicons name="school-outline" size={18} color={theme.sage} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.actionTitle, { color: theme.text }]}>{ch.name}</Text>
                  <Text style={[styles.actionSub, { color: theme.textMuted }]}>
                    {ch.attendancePercentage}% attendance · {ch.quizAveragePercentage}% quiz avg
                  </Text>
                </View>
              </View>
            ))}
          </EditorialCard>
        </>
      ) : null}
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  eyebrow: {
    fontSize: 12,
    fontWeight: '600',
  },
  greeting: {
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: -0.6,
    marginTop: 2,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: RADII.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 16,
    fontWeight: '700',
  },
  heroCard: {
    borderRadius: RADII.xl,
    padding: SPACING.xl,
    gap: SPACING.sm,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.1)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.pill,
  },
  heroPillText: {
    color: '#E0E7FF',
    fontSize: 11,
    fontWeight: '600',
  },
  heroMetric: {
    color: '#FFFFFF',
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: -0.5,
    marginTop: 4,
  },
  heroSub: {
    color: '#94A3B8',
    fontSize: 13,
  },
  heroTrack: {
    height: 6,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(255,255,255,0.14)',
    overflow: 'hidden',
    marginTop: 6,
  },
  heroFill: {
    height: '100%',
    borderRadius: RADII.pill,
    backgroundColor: '#818CF8',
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
    letterSpacing: 0.7,
  },
  groupedCard: {
    padding: 0,
    overflow: 'hidden',
  },
  desktopActionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.md,
  },
  desktopActionCard: {
    flexBasis: '30%',
    minWidth: 240,
    flexGrow: 1,
    gap: SPACING.xs,
  },
  chartsRow: {
    flexDirection: 'row',
    gap: SPACING.md,
    alignItems: 'stretch',
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md + 2,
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
