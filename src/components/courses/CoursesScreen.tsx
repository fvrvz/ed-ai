import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../contexts/AuthContext';
import { api } from '../../lib/api-client';
import { EditorialCard, ScreenContainer, SectionHeading, StatusBadge } from '../ui/Primitives';
import { NativeActionButton } from '../ui/NativeControls';
import { CourseFormCard } from './CourseFormCard';
import { RADII, SPACING, useTheme } from '../../theme/tokens';

export const CoursesScreen: React.FC = () => {
  const { isAdmin, isTeacher, isSuperAdmin } = useAuth();
  const theme = useTheme();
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
    queryClient.invalidateQueries({ queryKey: ['courses'] });
    queryClient.invalidateQueries({ queryKey: ['reports-overview'] });
  };

  const courses = data?.courses || [];

  return (
    <ScreenContainer keyboardAware>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <SectionHeading
            title="Courses"
            subtitle="Open a course for AI tutor, materials, quizzes, and issues."
          />
        </View>
        {isStaff ? (
          <NativeActionButton
            title={showCreate ? 'Close' : '+ New'}
            variant="secondary"
            onPress={() => setShowCreate((prev) => !prev)}
          />
        ) : null}
      </View>

      {isStaff && showCreate ? <CourseFormCard onCreate={handleCreate} /> : null}

      {isLoading ? (
        <Text style={[styles.emptyText, { color: theme.textMuted }]}>Loading courses…</Text>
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
      ) : (
        <>
          {courses.map((course) => (
            <Pressable
              key={course.id}
              onPress={() => router.push(`/(protected)/course/${course.id}`)}
              style={({ pressed }) => [pressed && { opacity: 0.85 }]}
            >
              <EditorialCard style={styles.courseCard}>
                <View style={styles.courseTop}>
                  <View style={[styles.courseIcon, { backgroundColor: theme.sageSoft }]}>
                    <Ionicons name="book-outline" size={18} color={theme.sage} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.courseTitle, { color: theme.text }]} numberOfLines={1}>
                      {course.title}
                    </Text>
                    <Text style={[styles.courseDesc, { color: theme.textMuted }]} numberOfLines={2}>
                      {course.description || 'Course workspace'}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={theme.textSubtle} />
                </View>
                <View style={styles.courseMeta}>
                  <StatusBadge
                    label={course.socratic_mode ? 'Socratic Tutor' : 'Direct Answers'}
                    tone={course.socratic_mode ? 'sage' : 'neutral'}
                  />
                </View>
              </EditorialCard>
            </Pressable>
          ))}
        </>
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
  courseCard: {
    gap: SPACING.sm,
  },
  courseTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  courseIcon: {
    width: 38,
    height: 38,
    borderRadius: RADII.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  courseTitle: {
    fontSize: 16,
    fontWeight: '600',
  },
  courseDesc: {
    fontSize: 13,
    marginTop: 2,
  },
  courseMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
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
