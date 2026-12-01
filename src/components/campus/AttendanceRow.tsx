import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { AttendanceRecord } from '../../lib/api-client';
import { EditorialCard, StatusBadge } from '../ui/Primitives';
import { SPACING, TYPOGRAPHY, useTheme } from '../../theme/tokens';

export function AttendanceRow({ record }: { record: AttendanceRecord }) {
  const theme = useTheme();
  const tone =
    record.status === 'present' ? 'sage' : record.status === 'absent' ? 'terracotta' : 'amber';

  return (
    <EditorialCard style={styles.row}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
          {record.course_title || 'Course'}
          {record.student_name ? ` · ${record.student_name}` : ''}
        </Text>
        <Text style={[styles.date, { color: theme.textMuted, fontFamily: TYPOGRAPHY.mono }]}>
          {record.attendance_date}
        </Text>
      </View>
      <StatusBadge label={record.status} tone={tone} />
    </EditorialCard>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  title: {
    fontSize: 14,
    fontWeight: '600',
  },
  date: {
    fontSize: 12,
  },
});
