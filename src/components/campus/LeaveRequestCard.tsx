import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { LeaveItem } from '../../lib/api-client';
import { EditorialCard, StatusBadge } from '../ui/Primitives';
import { NativeActionButton } from '../ui/NativeControls';
import { SPACING, TYPOGRAPHY, useTheme } from '../../theme/tokens';

interface LeaveRequestCardProps {
  leave: LeaveItem;
  isStaff: boolean;
  onReview: (leave: LeaveItem, status: 'approved' | 'rejected') => void;
}

export function LeaveRequestCard({ leave, isStaff, onReview }: LeaveRequestCardProps) {
  const theme = useTheme();

  const tone =
    leave.status === 'approved' ? 'sage' : leave.status === 'rejected' ? 'terracotta' : 'amber';

  return (
    <EditorialCard style={styles.card}>
      <View style={styles.topRow}>
        <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
          {leave.student_name || 'Student'} · {leave.leave_type.toUpperCase()}
        </Text>
        <StatusBadge label={leave.status} tone={tone} />
      </View>
      <Text style={[styles.dates, { color: theme.textMuted, fontFamily: TYPOGRAPHY.mono }]}>
        {leave.from_date} → {leave.to_date}
      </Text>
      <Text style={[styles.reason, { color: theme.text }]}>{leave.reason}</Text>

      {isStaff && leave.status === 'pending' ? (
        <View style={styles.actions}>
          <NativeActionButton
            title="Approve"
            onPress={() => onReview(leave, 'approved')}
            style={{ flex: 1 }}
          />
          <NativeActionButton
            title="Reject"
            variant="danger"
            onPress={() => onReview(leave, 'rejected')}
            style={{ flex: 1 }}
          />
        </View>
      ) : null}
    </EditorialCard>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: SPACING.xs,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  title: {
    fontSize: 14,
    fontWeight: '600',
    flex: 1,
  },
  dates: {
    fontSize: 12,
  },
  reason: {
    fontSize: 13,
    lineHeight: 19,
  },
  actions: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
});
