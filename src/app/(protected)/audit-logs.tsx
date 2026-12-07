import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@contexts/AuthContext';
import { api } from '@lib/api-client';
import { getPlanPolicy } from '@lib/plan-policies';
import { EditorialCard, ScreenContainer, StatusBadge } from '@ui/Primitives';
import { ScreenHeader } from '@ui/ScreenHeader';
import { ListSkeleton } from '@ui/Skeleton';
import { RADII, SPACING, TYPOGRAPHY, useTheme } from '@theme/tokens';

export default function AuditLogsScreen() {
  const theme = useTheme();
  const { isSuperAdmin, institutionSubscription } = useAuth();
  const policy = getPlanPolicy(institutionSubscription?.subscriptionPlan);
  const canAccessAudit = isSuperAdmin || policy.auditLogs;

  const { data, isLoading } = useQuery({
    queryKey: ['audit-logs'],
    queryFn: () => api.listAuditLogs(),
    enabled: canAccessAudit,
  });

  const logs = data?.logs || [];

  return (
    <ScreenContainer maxWidth={1020}>
      <ScreenHeader
        title="Audit History"
        subtitle="Critical changes across members, courses, and organization"
      />

      {!canAccessAudit ? (
        <EditorialCard style={styles.emptyCard}>
          <Ionicons name="lock-closed-outline" size={26} color={theme.textSubtle} />
          <Text style={[styles.emptyText, { color: theme.text }]}>
            Audit History requires Campus Yearly or Institution Enterprise.
          </Text>
          <Text style={[styles.emptyText, { color: theme.textMuted }]}>
            Current plan: {policy.label}
          </Text>
        </EditorialCard>
      ) : isLoading ? (
        <ListSkeleton rows={5} />
      ) : logs.length === 0 ? (
        <EditorialCard style={styles.emptyCard}>
          <Ionicons name="time-outline" size={26} color={theme.textSubtle} />
          <Text style={[styles.emptyText, { color: theme.textMuted }]}>
            No critical actions recorded yet.
          </Text>
        </EditorialCard>
      ) : (
        <EditorialCard style={styles.listCard}>
          {logs.map((log, idx) => (
            <View
              key={log.id}
              style={[
                styles.row,
                idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
              ]}
            >
              <View style={[styles.dot, { backgroundColor: theme.sageSoft }]}>
                <Ionicons name="shield-outline" size={16} color={theme.sage} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.action, { color: theme.text }]}>
                  {log.action.replace(/_/g, ' ').toUpperCase()}
                </Text>
                <Text style={[styles.target, { color: theme.textMuted }]}>
                  {log.target_label || log.target_type} · by {log.actor_name}
                </Text>
                <Text style={[styles.time, { color: theme.textSubtle, fontFamily: TYPOGRAPHY.mono }]}>
                  {log.created_at}
                </Text>
              </View>
              <StatusBadge label={log.actor_role} tone="neutral" />
            </View>
          ))}
        </EditorialCard>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  emptyCard: {
    alignItems: 'center',
    paddingVertical: SPACING.xl,
    gap: SPACING.xs,
  },
  emptyText: {
    fontSize: 13,
  },
  listCard: {
    padding: 0,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
  },
  dot: {
    width: 34,
    height: 34,
    borderRadius: RADII.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  action: {
    fontSize: 12,
    fontWeight: '700',
  },
  target: {
    fontSize: 13,
  },
  time: {
    fontSize: 11,
  },
});
