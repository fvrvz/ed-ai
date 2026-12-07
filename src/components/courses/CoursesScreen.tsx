import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useAuth } from '@contexts/AuthContext';
import { api } from '@lib/api-client';
import { EditorialCard, ScreenContainer, SectionHeading, StatusBadge } from '@ui/Primitives';
import { triggerLayoutTransition } from '@ui/Motion';
import { NativeActionButton } from '@ui/NativeControls';
import { ListSkeleton } from '@ui/Skeleton';
import { CourseFormCard } from '@components/courses/CourseFormCard';
import { UserMenuButton } from '@components/navigation/UserMenuButton';
import { useIsDesktopWeb } from '@components/layout/ResponsiveWebShell';
import { useToast } from '@contexts/ToastContext';
import { RADII, SPACING, useTheme } from '@theme/tokens';

export const CoursesScreen: React.FC = () => {
  const { isAdmin, isTeacher, isSuperAdmin } = useAuth();
  const { showToast } = useToast();
  const theme = useTheme();
  const isDesktopWeb = useIsDesktopWeb();
  const router = useRouter();
  const queryClient = useQueryClient();
  const isStaff = isAdmin || isTeacher || isSuperAdmin;
  const [showCreate, setShowCreate] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['courses'],
    queryFn: () => api.listCourses(),
  });

  const handleCreate = async (payload: {
    title: string;
    description?: string;
    socraticMode?: boolean;
  }) => {
    await api.createCourse({ ...payload, isPublished: true });
    setShowCreate(false);
    showToast({ type: 'success', title: 'Course created' });
    queryClient.invalidateQueries({ queryKey: ['courses'] });
    queryClient.invalidateQueries({ queryKey: ['reports-overview'] });
  };

  const courses = data?.courses || [];

  return (
    <ScreenContainer keyboardAware safeBottom={false}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <SectionHeading
            title="Courses"
            subtitle="Open a course for study assistant, notes, quizzes, and Q&A."
          />
        </View>
        <View style={styles.headerActions}>
          {isStaff ? (
            <View style={styles.newBtnWrap}>
              <NativeActionButton
                title={showCreate ? 'Close' : '+ New'}
                variant="secondary"
                onPress={() => {
                  triggerLayoutTransition();
                  setShowCreate((prev) => !prev);
                }}
              />
            </View>
          ) : null}
          <UserMenuButton />
        </View>
      </View>

      {isStaff && showCreate ? (
        <View style={isDesktopWeb ? { maxWidth: 680 } : undefined}>
          <CourseFormCard onCreate={handleCreate} />
        </View>
      ) : null}

      {isLoading ? (
        <ListSkeleton rows={4} />
      ) : courses.length === 0 ? (
        <EditorialCard style={styles.emptyCard}>
          <Ionicons name="library-outline" size={26} color={theme.textSubtle} />
          <Text style={[styles.emptyTitle, { color: theme.text }]}>No courses yet</Text>
          <Text style={[styles.emptyText, { color: theme.textMuted }]}>
            {isStaff
              ? 'Tap + New to create your first course workspace.'
              : 'Courses published by your faculty will appear here.'}
          </Text>
        </EditorialCard>
      ) : isDesktopWeb ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.md }}>
          {courses.map((course) => (
            <EditorialCard
              key={course.id}
              style={{ flexBasis: '31%', minWidth: 260, flexGrow: 1, gap: SPACING.sm }}
              onPress={() => router.push(`/(protected)/course/${course.id}`)}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACING.sm }}>
                <View style={[styles.courseIcon, { backgroundColor: theme.sageSoft }]}>
                  <Text style={[styles.courseInitial, { color: theme.sage }]}>
                    {(course.title?.[0] || 'C').toUpperCase()}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.courseTitle, { color: theme.text }]} numberOfLines={1}>
                    {course.title}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={theme.textSubtle} />
              </View>
              <Text style={[styles.courseDesc, { color: theme.textMuted }]} numberOfLines={2}>
                {course.description || 'Course workspace'}
              </Text>
              <View style={styles.courseMeta}>
                <StatusBadge
                  label={course.socratic_mode ? 'Socratic Tutor' : 'Direct Answers'}
                  tone={course.socratic_mode ? 'sage' : 'neutral'}
                />
              </View>
            </EditorialCard>
          ))}
        </View>
      ) : (
        <EditorialCard style={styles.groupedCard}>
          {courses.map((course, idx) => (
            <Pressable
              key={course.id}
              onPressIn={() => {
                void queryClient.prefetchQuery({
                  queryKey: ['course-docs', course.id],
                  queryFn: () => api.listDocuments(course.id),
                });
                void queryClient.prefetchQuery({
                  queryKey: ['course-issues', course.id],
                  queryFn: () => api.listIssues({ courseId: course.id }),
                });
                void queryClient.prefetchQuery({
                  queryKey: ['course-quizzes', course.id],
                  queryFn: () => api.listQuizzes(course.id),
                });
              }}
              onPress={() => {
                if (Platform.OS !== 'web') {
                  Haptics.selectionAsync().catch(() => {});
                }
                router.push(`/(protected)/course/${course.id}`);
              }}
              style={({ pressed }) => [
                styles.courseRow,
                idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
                pressed && { backgroundColor: theme.bgElevated },
              ]}
            >
              <View style={[styles.courseIcon, { backgroundColor: theme.sageSoft }]}>
                <Text style={[styles.courseInitial, { color: theme.sage }]}>
                  {(course.title?.[0] || 'C').toUpperCase()}
                </Text>
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={[styles.courseTitle, { color: theme.text }]} numberOfLines={1}>
                  {course.title}
                </Text>
                <Text style={[styles.courseDesc, { color: theme.textMuted }]} numberOfLines={1}>
                  {course.description || 'Course workspace'}
                </Text>
                <View style={styles.courseMeta}>
                  <StatusBadge
                    label={course.socratic_mode ? 'Socratic Tutor' : 'Direct Answers'}
                    tone={course.socratic_mode ? 'sage' : 'neutral'}
                  />
                </View>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.textSubtle} />
            </Pressable>
          ))}
        </EditorialCard>
      )}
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
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  newBtnWrap: {
    width: 84,
  },
  groupedCard: {
    padding: 0,
    overflow: 'hidden',
  },
  courseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md + 2,
  },
  courseIcon: {
    width: 42,
    height: 42,
    borderRadius: RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  courseInitial: {
    fontSize: 16,
    fontWeight: '700',
  },
  courseTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  courseDesc: {
    fontSize: 12,
  },
  courseMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: SPACING.xl,
    gap: SPACING.xs,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  emptyText: {
    fontSize: 13,
    textAlign: 'center',
  },
});
