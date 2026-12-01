import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useToast } from '@contexts/ToastContext';
import { AppInput, EditorialCard } from '@ui/Primitives';
import { NativeActionButton } from '@ui/NativeControls';
import { RADII, SPACING, useTheme } from '@theme/tokens';

type LeaveType = 'medical' | 'personal' | 'academic';

const LEAVE_TYPES: ReadonlyArray<LeaveType> = ['medical', 'personal', 'academic'];

interface LeaveFormCardProps {
  onSubmitLeave: (payload: {
    leaveType: LeaveType;
    fromDate: string;
    toDate: string;
    reason: string;
  }) => Promise<void>;
}

export function LeaveFormCard({ onSubmitLeave }: LeaveFormCardProps) {
  const theme = useTheme();
  const { showToast } = useToast();
  const [leaveType, setLeaveType] = useState<LeaveType>('personal');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async () => {
    if (!fromDate.trim() || !toDate.trim() || !reason.trim()) {
      showToast({ type: 'error', title: 'Missing details', message: 'Enter dates and reason for leave.' });
      return;
    }
    setBusy(true);
    try {
      await onSubmitLeave({
        leaveType,
        fromDate: fromDate.trim(),
        toDate: toDate.trim(),
        reason: reason.trim(),
      });
      setFromDate('');
      setToDate('');
      setReason('');
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Submit failed',
        message: err instanceof Error ? err.message : 'Failed to submit leave',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <EditorialCard style={styles.card}>
      <Text style={[styles.heading, { color: theme.text }]}>Request Leave</Text>
      <View style={styles.chipRow}>
        {LEAVE_TYPES.map((t) => {
          const active = leaveType === t;
          return (
            <Pressable
              key={t}
              onPress={() => setLeaveType(t)}
              style={[
                styles.chip,
                {
                  borderColor: active ? theme.sage : theme.borderStrong,
                  backgroundColor: active ? theme.sageSoft : theme.bgElevated,
                },
              ]}
            >
              <Text style={[styles.chipText, { color: active ? theme.sage : theme.text }]}>
                {t.toUpperCase()}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.dateRow}>
        <View style={{ flex: 1 }}>
          <AppInput placeholder="From (YYYY-MM-DD)" value={fromDate} onChangeText={setFromDate} />
        </View>
        <View style={{ flex: 1 }}>
          <AppInput placeholder="To (YYYY-MM-DD)" value={toDate} onChangeText={setToDate} />
        </View>
      </View>
      <AppInput placeholder="Reason for absence..." multiline value={reason} onChangeText={setReason} />
      <NativeActionButton
        title={busy ? 'Submitting…' : 'Submit Leave Request'}
        loading={busy}
        onPress={handleSubmit}
      />
    </EditorialCard>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: SPACING.sm,
  },
  heading: {
    fontSize: 15,
    fontWeight: '700',
  },
  chipRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  chip: {
    flex: 1,
    minHeight: 38,
    borderRadius: RADII.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  dateRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
});
