import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../contexts/AuthContext';
import { api, LeaveItem } from '../../lib/api-client';
import {
  AppButton,
  AppInput,
  EditorialCard,
  ScreenContainer,
  SectionHeading,
  StatusBadge,
} from '../ui/Primitives';
import { RADII, SPACING, TYPOGRAPHY, useTheme } from '../../theme/tokens';

export const ReportsDashboardView: React.FC = () => {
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
      <SectionHeading
        eyebrow={isStaff ? 'Faculty & Admin Overview' : 'Student Academic Pulse'}
        title={`Hello, ${user?.firstName || 'Scholar'}`}
        subtitle="Grounded RAG intelligence, attendance, leaves & course progress."
      />

      <View style={styles.kpiGrid}>
        <EditorialCard style={styles.kpiCard}>
          <Text style={[styles.kpiVal, { color: theme.sage, fontFamily: TYPOGRAPHY.serif }]}>
            {ov?.attendancePercentage ?? 100}%
          </Text>
          <Text style={[styles.kpiLabel, { color: theme.textMuted }]}>Attendance</Text>
        </EditorialCard>

        <EditorialCard style={styles.kpiCard}>
          <Text style={[styles.kpiVal, { color: theme.text, fontFamily: TYPOGRAPHY.serif }]}>
            {ov?.totalCourses ?? 0}
          </Text>
          <Text style={[styles.kpiLabel, { color: theme.textMuted }]}>Courses</Text>
        </EditorialCard>

        <EditorialCard style={styles.kpiCard}>
          <Text style={[styles.kpiVal, { color: theme.terracotta, fontFamily: TYPOGRAPHY.serif }]}>
            {ov?.openIssues ?? 0}
          </Text>
          <Text style={[styles.kpiLabel, { color: theme.textMuted }]}>Open Gaps &amp; Issues</Text>
        </EditorialCard>

        <EditorialCard style={styles.kpiCard}>
          <Text style={[styles.kpiVal, { color: theme.sage, fontFamily: TYPOGRAPHY.serif }]}>
            {ov?.quizAveragePercentage ?? 0}%
          </Text>
          <Text style={[styles.kpiLabel, { color: theme.textMuted }]}>Quiz Average</Text>
        </EditorialCard>
      </View>

      <EditorialCard style={{ gap: SPACING.sm }}>
        <StatusBadge label={`Role: ${user?.role?.toUpperCase()}`} tone="sage" />
        <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>
          {user?.email}
        </Text>
        <Text style={{ color: theme.textMuted, fontSize: 13 }}>
          Pending leave requests: {ov?.pendingLeaves ?? 0} • Indexed documents: {ov?.totalDocuments ?? 0}
        </Text>
        <AppButton label="Sign Out" variant="secondary" onPress={logout} />
      </EditorialCard>
    </ScreenContainer>
  );
};

export const CoursesListView: React.FC = () => {
  const { isAdmin, isTeacher, isSuperAdmin } = useAuth();
  const isStaff = isAdmin || isTeacher || isSuperAdmin;
  const router = useRouter();
  const theme = useTheme();
  const queryClient = useQueryClient();

  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [creating, setCreating] = useState(false);

  const { data } = useQuery({
    queryKey: ['courses'],
    queryFn: () => api.listCourses(),
  });

  const handleCreate = async () => {
    if (!title.trim()) return;
    setCreating(true);
    try {
      await api.createCourse({ title: title.trim(), description: desc.trim(), isPublished: true });
      setTitle('');
      setDesc('');
      queryClient.invalidateQueries({ queryKey: ['courses'] });
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to create course');
    } finally {
      setCreating(false);
    }
  };

  return (
    <ScreenContainer keyboardAware>
      <SectionHeading
        eyebrow="Syllabus-Locked AI"
        title="Courses & Study Rooms"
        subtitle="Tap any course to open RAG AI Chat, Materials, Quizzes, and Issues."
      />

      {isStaff ? (
        <EditorialCard style={{ gap: SPACING.sm }}>
          <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>Create New Course</Text>
          <AppInput placeholder="Course title (e.g. CS-301 Neural Networks)" value={title} onChangeText={setTitle} />
          <AppInput placeholder="Short description..." value={desc} onChangeText={setDesc} />
          <AppButton label="Create & Publish Course" loading={creating} onPress={handleCreate} />
        </EditorialCard>
      ) : null}

      {(data?.courses || []).map((course) => (
        <EditorialCard
          key={course.id}
          onPress={() => router.push({ pathname: '/course/[id]' as never, params: { id: course.id } } as never)}
          style={{ gap: SPACING.xs }}
        >
          <View style={styles.rowBetween}>
            <Text style={[styles.courseTitle, { color: theme.text }]}>{course.title}</Text>
            <StatusBadge
              label={course.is_published ? 'Live' : 'Draft'}
              tone={course.is_published ? 'sage' : 'amber'}
            />
          </View>
          {course.description ? (
            <Text style={{ color: theme.textMuted, fontSize: 13 }} numberOfLines={2}>
              {course.description}
            </Text>
          ) : null}
          <View style={[styles.rowBetween, { marginTop: 6 }]}>
            <Text style={{ color: theme.textSubtle, fontSize: 12, fontFamily: TYPOGRAPHY.mono }}>
              {course.document_count ?? 0} docs • {course.open_issues_count ?? 0} open issues
            </Text>
            <Text style={{ color: theme.sage, fontSize: 13, fontWeight: '700' }}>Open →</Text>
          </View>
        </EditorialCard>
      ))}
    </ScreenContainer>
  );
};

export const CampusOperationsView: React.FC = () => {
  const { isAdmin, isTeacher, isSuperAdmin } = useAuth();
  const isStaff = isAdmin || isTeacher || isSuperAdmin;
  const theme = useTheme();
  const queryClient = useQueryClient();

  const [leaveType, setLeaveType] = useState<'medical' | 'personal' | 'academic'>('medical');
  const [fromDate, setFromDate] = useState('2026-12-01');
  const [toDate, setToDate] = useState('2026-12-02');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const leavesQuery = useQuery({ queryKey: ['leaves'], queryFn: () => api.listLeaves() });
  const attendanceQuery = useQuery({ queryKey: ['attendance'], queryFn: () => api.listAttendance() });

  const handleApplyLeave = async () => {
    if (!reason.trim()) return;
    setSubmitting(true);
    try {
      await api.applyLeave({ fromDate, toDate, leaveType, reason: reason.trim() });
      setReason('');
      queryClient.invalidateQueries({ queryKey: ['leaves'] });
      Alert.alert('Submitted', 'Leave request sent for faculty approval.');
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to apply');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReviewLeave = async (leave: LeaveItem, status: 'approved' | 'rejected') => {
    try {
      await api.reviewLeave(leave.id, status);
      queryClient.invalidateQueries({ queryKey: ['leaves'] });
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not update leave');
    }
  };

  return (
    <ScreenContainer keyboardAware>
      <SectionHeading
        eyebrow="Campus Operations"
        title="Attendance & Leaves"
        subtitle="Track attendance records and manage leave applications."
      />

      {!isStaff ? (
        <EditorialCard style={{ gap: SPACING.sm }}>
          <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>Apply for Leave</Text>
          <View style={styles.chipRow}>
            {(['medical', 'personal', 'academic'] as const).map((lt) => (
              <Pressable
                key={lt}
                onPress={() => setLeaveType(lt)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: leaveType === lt ? theme.sage : theme.bgElevated,
                    borderColor: leaveType === lt ? theme.sage : theme.borderStrong,
                  },
                ]}
              >
                <Text style={{ color: leaveType === lt ? theme.onAccent : theme.text, fontWeight: '600', fontSize: 12, textTransform: 'capitalize' }}>
                  {lt}
                </Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.chipRow}>
            <View style={{ flex: 1 }}>
              <AppInput label="From" value={fromDate} onChangeText={setFromDate} />
            </View>
            <View style={{ flex: 1 }}>
              <AppInput label="To" value={toDate} onChangeText={setToDate} />
            </View>
          </View>
          <AppInput label="Reason" placeholder="Reason for leave..." multiline value={reason} onChangeText={setReason} />
          <AppButton label="Submit Leave Request" loading={submitting} onPress={handleApplyLeave} />
        </EditorialCard>
      ) : null}

      <Text style={{ color: theme.text, fontWeight: '700', fontSize: 16 }}>Leave Requests</Text>
      {(leavesQuery.data?.leaves || []).map((lv) => (
        <EditorialCard key={lv.id} style={{ gap: SPACING.xs }}>
          <View style={styles.rowBetween}>
            <Text style={{ color: theme.text, fontWeight: '700', fontSize: 14 }}>
              {lv.student_name || 'Student'} • {lv.leave_type.toUpperCase()}
            </Text>
            <StatusBadge
              label={lv.status}
              tone={lv.status === 'approved' ? 'sage' : lv.status === 'rejected' ? 'terracotta' : 'amber'}
            />
          </View>
          <Text style={{ color: theme.textMuted, fontSize: 12, fontFamily: TYPOGRAPHY.mono }}>
            {lv.from_date} → {lv.to_date}
          </Text>
          <Text style={{ color: theme.text, fontSize: 13 }}>{lv.reason}</Text>

          {isStaff && lv.status === 'pending' ? (
            <View style={[styles.chipRow, { marginTop: 6 }]}>
              <AppButton label="Approve" onPress={() => handleReviewLeave(lv, 'approved')} style={{ flex: 1 }} />
              <AppButton label="Reject" variant="terracotta" onPress={() => handleReviewLeave(lv, 'rejected')} style={{ flex: 1 }} />
            </View>
          ) : null}
        </EditorialCard>
      ))}

      <Text style={{ color: theme.text, fontWeight: '700', fontSize: 16, marginTop: SPACING.sm }}>
        Recent Attendance
      </Text>
      {(attendanceQuery.data?.records || []).slice(0, 10).map((rec) => (
        <EditorialCard key={rec.id} style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: theme.text, fontWeight: '600', fontSize: 14 }}>
              {rec.course_title || 'Course'} {rec.student_name ? `· ${rec.student_name}` : ''}
            </Text>
            <Text style={{ color: theme.textMuted, fontSize: 12, fontFamily: TYPOGRAPHY.mono }}>
              {rec.attendance_date}
            </Text>
          </View>
          <StatusBadge
            label={rec.status}
            tone={rec.status === 'present' ? 'sage' : rec.status === 'absent' ? 'terracotta' : 'amber'}
          />
        </EditorialCard>
      ))}
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  kpiCard: {
    width: '48%',
    flexGrow: 1,
    gap: 2,
  },
  kpiVal: {
    fontSize: 30,
  },
  kpiLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    flexWrap: 'wrap',
  },
  courseTitle: {
    fontSize: 16,
    fontWeight: '700',
    flex: 1,
  },
  chipRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  chip: {
    flex: 1,
    minHeight: 40,
    borderRadius: RADII.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
