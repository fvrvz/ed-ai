import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@contexts/AuthContext';
import { useToast } from '@contexts/ToastContext';
import { api, type LeaveItem } from '@lib/api-client';
import { EditorialCard, ScreenContainer, SectionHeading } from '@ui/Primitives';
import { NativeSegmentedTabs } from '@ui/NativeControls';
import { ListSkeleton } from '@ui/Skeleton';
import { UserMenuButton } from '@components/navigation/UserMenuButton';
import { useIsDesktopWeb } from '@components/layout/ResponsiveWebShell';
import { AttendanceRow } from '@components/campus/AttendanceRow';
import { LeaveFormCard } from '@components/campus/LeaveFormCard';
import { LeaveRequestCard } from '@components/campus/LeaveRequestCard';
import { QrAttendanceCard } from '@components/campus/QrAttendanceCard';
import { SPACING, useTheme } from '@theme/tokens';

type CampusTab = 'leaves' | 'attendance';

const CAMPUS_TABS: ReadonlyArray<{ value: CampusTab; label: string }> = [
  { value: 'leaves', label: 'Leave Requests' },
  { value: 'attendance', label: 'Attendance' },
];

export const CampusScreen: React.FC = () => {
  const { isAdmin, isTeacher, isSuperAdmin } = useAuth();
  const { showToast } = useToast();
  const theme = useTheme();
  const isDesktopWeb = useIsDesktopWeb();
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
    showToast({ type: 'success', title: 'Leave request submitted' });
    queryClient.invalidateQueries({ queryKey: ['leaves'] });
    queryClient.invalidateQueries({ queryKey: ['reports-overview'] });
  };

  const handleReviewLeave = async (item: LeaveItem, status: 'approved' | 'rejected') => {
    try {
      await api.reviewLeave(item.id, status);
      showToast({
        type: 'success',
        title: status === 'approved' ? 'Leave approved' : 'Leave rejected',
      });
      queryClient.invalidateQueries({ queryKey: ['leaves'] });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Update failed',
        message: err instanceof Error ? err.message : 'Failed to update leave',
      });
    }
  };

  const leaves = leavesQuery.data?.leaves || [];
  const records = (attendanceQuery.data?.records || []).slice(0, 20);

  return (
    <ScreenContainer keyboardAware safeBottom={false}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <SectionHeading
            title="Campus"
            subtitle={
              isStaff
                ? 'Review leave applications and attendance logs.'
                : 'Submit leave requests and track attendance.'
            }
          />
        </View>
        {!isDesktopWeb ? <UserMenuButton /> : null}
      </View>

      <NativeSegmentedTabs
        label="Campus Section"
        options={CAMPUS_TABS}
        value={section}
        onChange={setSection}
      />

      {section === 'leaves' ? (
        <View style={isDesktopWeb && !isStaff ? { flexDirection: 'row', gap: SPACING.lg, alignItems: 'flex-start' } : { gap: SPACING.md }}>
          {!isStaff ? (
            <View style={isDesktopWeb ? { width: 380 } : undefined}>
              <LeaveFormCard onSubmitLeave={handleSubmitLeave} />
            </View>
          ) : null}
          <View style={isDesktopWeb ? { flex: 1, gap: SPACING.md } : { gap: SPACING.md }}>
            {leavesQuery.isLoading ? (
              <ListSkeleton rows={3} />
            ) : leaves.length === 0 ? (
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
          </View>
        </View>
      ) : (
        <View style={isDesktopWeb ? { flexDirection: 'row', gap: SPACING.lg, alignItems: 'flex-start' } : { gap: SPACING.md }}>
          <View style={isDesktopWeb ? { width: 380 } : undefined}>
            <QrAttendanceCard isStaff={isStaff} />
          </View>
          <View style={isDesktopWeb ? { flex: 1, gap: SPACING.md } : { gap: SPACING.md }}>
            {attendanceQuery.isLoading ? (
              <ListSkeleton rows={4} />
            ) : records.length === 0 ? (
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
          </View>
        </View>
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
  empty: {
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: SPACING.md,
  },
});
