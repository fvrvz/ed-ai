import React, { useState } from 'react';
import { Alert, StyleSheet, Text } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@contexts/AuthContext';
import { api, type LeaveItem } from '@lib/api-client';
import { EditorialCard, ScreenContainer, SectionHeading } from '@ui/Primitives';
import { NativeSegmentedTabs } from '@ui/NativeControls';
import { AttendanceRow } from '@components/campus/AttendanceRow';
import { LeaveFormCard } from '@components/campus/LeaveFormCard';
import { LeaveRequestCard } from '@components/campus/LeaveRequestCard';
import { SPACING, useTheme } from '@theme/tokens';

type CampusTab = 'leaves' | 'attendance';

const CAMPUS_TABS: ReadonlyArray<{ value: CampusTab; label: string }> = [
  { value: 'leaves', label: 'Leave Requests' },
  { value: 'attendance', label: 'Attendance' },
];

export const CampusScreen: React.FC = () => {
  const { isAdmin, isTeacher, isSuperAdmin } = useAuth();
  const theme = useTheme();
  const queryClient = useQueryClient();
  const isStaff = isAdmin || isTeacher || isSuperAdmin;
  const [section, setSection] = useState<CampusTab>('leaves');

  const leavesQuery = useQuery({
    queryKey: ['leaves'],
    queryFn: () => api.listLeaves(),
  });

  const attendanceQuery = useQuery({
    queryKey: ['attendance'],
    queryFn: () => api.listAttendance(),
  });

  const handleSubmitLeave = async (payload: {
    leaveType: 'medical' | 'personal' | 'academic';
    fromDate: string;
    toDate: string;
    reason: string;
  }) => {
    await api.applyLeave(payload);
    queryClient.invalidateQueries({ queryKey: ['leaves'] });
    queryClient.invalidateQueries({ queryKey: ['reports-overview'] });
  };

  const handleReviewLeave = async (item: LeaveItem, status: 'approved' | 'rejected') => {
    try {
      await api.reviewLeave(item.id, status);
      queryClient.invalidateQueries({ queryKey: ['leaves'] });
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to update leave');
    }
  };

  const leaves = leavesQuery.data?.leaves || [];
  const records = (attendanceQuery.data?.records || []).slice(0, 20);

  return (
    <ScreenContainer keyboardAware>
      <SectionHeading
        title="Campus"
        subtitle={
          isStaff
            ? 'Review leave applications and attendance logs.'
            : 'Submit leave requests and track attendance.'
        }
      />

      <NativeSegmentedTabs
        label="Campus Section"
        options={CAMPUS_TABS}
        value={section}
        onChange={setSection}
      />

      {section === 'leaves' ? (
        <>
          {!isStaff ? <LeaveFormCard onSubmitLeave={handleSubmitLeave} /> : null}
          {leaves.length === 0 ? (
            <EditorialCard>
              <Text style={[styles.empty, { color: theme.textMuted }]}>
                No leave requests found.
              </Text>
            </EditorialCard>
          ) : (
            <>
              {leaves.map((lv) => (
                <LeaveRequestCard
                  key={lv.id}
                  leave={lv}
                  isStaff={isStaff}
                  onReview={handleReviewLeave}
                />
              ))}
            </>
          )}
        </>
      ) : (
        <>
          {records.length === 0 ? (
            <EditorialCard>
              <Text style={[styles.empty, { color: theme.textMuted }]}>
                No attendance records yet.
              </Text>
            </EditorialCard>
          ) : (
            <>
              {records.map((rec) => (
                <AttendanceRow key={rec.id} record={rec} />
              ))}
            </>
          )}
        </>
      )}
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  empty: {
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: SPACING.md,
  },
});
