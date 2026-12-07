import React, { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { useToast } from '@contexts/ToastContext';
import { api } from '@lib/api-client';
import { getPlanPolicy, type EdaiPlanId } from '@lib/plan-policies';
import { AppButton, AppInput, EditorialCard, StatusBadge } from '@ui/Primitives';
import { ListSkeleton } from '@ui/Skeleton';
import { RADII, SPACING, TYPOGRAPHY, useTheme } from '@theme/tokens';

const PLANS: Array<{ id: EdaiPlanId; label: string; defaultFee: string }> = [
  { id: 'trial', label: 'Free Trial', defaultFee: '0' },
  { id: 'starter_yearly', label: 'Starter', defaultFee: '199' },
  { id: 'campus_yearly', label: 'Campus', defaultFee: '499' },
  { id: 'enterprise_yearly', label: 'Enterprise', defaultFee: '1299' },
];

export function ClientManageModal({
  clientId,
  visible,
  onClose,
}: {
  clientId: string | null;
  visible: boolean;
  onClose: () => void;
}) {
  const theme = useTheme();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const detailQuery = useQuery({
    queryKey: ['client-detail', clientId],
    queryFn: () => api.getClient(clientId!),
    enabled: Boolean(visible && clientId),
  });

  const client = detailQuery.data?.client;
  const payments = detailQuery.data?.payments || [];
  const roleStats = detailQuery.data?.roleStats || [];

  const [selectedPlan, setSelectedPlan] = useState<EdaiPlanId>('campus_yearly');
  const [days, setDays] = useState('365');
  const [amount, setAmount] = useState('499');
  const [paymentMethod, setPaymentMethod] = useState('Bank / UPI');
  const [paymentRef, setPaymentRef] = useState('');
  const [notes, setNotes] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);

  useEffect(() => {
    if (client) {
      const p = (client.subscription_plan || 'campus_yearly') as EdaiPlanId;
      setSelectedPlan(p);
      const match = PLANS.find((x) => x.id === p);
      setAmount(match?.defaultFee ?? '499');
    }
  }, [client]);

  const runAction = async (
    action: 'activate_yearly' | 'renew' | 'change_plan' | 'extend_trial' | 'disable' | 'reactivate',
    label: string,
  ) => {
    if (!clientId) return;
    setBusyAction(action);
    try {
      await api.updateClientSubscription(clientId, {
        action,
        plan: selectedPlan,
        days: Number(days) || (action === 'extend_trial' ? 14 : 365),
        amount: Number(amount) || 0,
        currency: 'USD',
        paymentMethod: paymentMethod.trim() || 'manual',
        paymentRef: paymentRef.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      setPaymentRef('');
      setNotes('');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['clients'] }),
        queryClient.invalidateQueries({ queryKey: ['client-detail', clientId] }),
      ]);
      showToast({ type: 'success', title: label });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Update failed',
        message: err instanceof Error ? err.message : 'Unable to update client',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const policy = getPlanPolicy(client?.subscription_plan);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[styles.container, { backgroundColor: theme.bg }]}>
        <View style={[styles.topBar, { borderBottomColor: theme.border, backgroundColor: theme.card }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
              {client?.name || 'Manage Institution'}
            </Text>
            <Text style={[styles.subtitle, { color: theme.textMuted, fontFamily: TYPOGRAPHY.mono }]}>
              {client ? `${client.code} · ${policy.label}` : 'Loading details…'}
            </Text>
          </View>
          <Pressable onPress={onClose} style={styles.closeBtn} hitSlop={8}>
            <Ionicons name="close" size={22} color={theme.text} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {detailQuery.isLoading || !client ? (
            <ListSkeleton rows={4} />
          ) : (
            <>
              <EditorialCard style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={[styles.sectionTitle, { color: theme.text }]}>Subscription Status</Text>
                  <StatusBadge
                    label={
                      !client.is_active
                        ? 'Deactivated'
                        : client.subscription_status === 'trial'
                          ? 'Trial Active'
                          : 'Active'
                    }
                    tone={client.is_active ? 'sage' : 'danger'}
                  />
                </View>
                <Text style={[styles.metaText, { color: theme.textMuted }]}>
                  Expires:{' '}
                  {client.subscription_status === 'trial'
                    ? client.trial_ends_at || 'N/A'
                    : client.subscription_ends_at || 'N/A'}
                </Text>
                <View style={styles.statsRow}>
                  <Text style={[styles.statChip, { backgroundColor: theme.bgElevated, color: theme.text }]}>
                    Courses: {detailQuery.data?.courseCount ?? 0}
                  </Text>
                  {roleStats.map((r) => (
                    <Text
                      key={r.role}
                      style={[styles.statChip, { backgroundColor: theme.bgElevated, color: theme.text }]}
                    >
                      {r.role}: {r.total}
                    </Text>
                  ))}
                </View>
              </EditorialCard>

              <EditorialCard style={styles.card}>
                <Text style={[styles.sectionTitle, { color: theme.text }]}>Renew / Record Fee Payment</Text>
                <View style={styles.planGrid}>
                  {PLANS.map((p) => {
                    const active = selectedPlan === p.id;
                    return (
                      <Pressable
                        key={p.id}
                        onPress={() => {
                          setSelectedPlan(p.id);
                          setAmount(p.defaultFee);
                          if (p.id === 'trial') setDays('14');
                          else setDays('365');
                        }}
                        style={[
                          styles.planChip,
                          {
                            borderColor: active ? theme.sage : theme.borderStrong,
                            backgroundColor: active ? theme.sageSoft : theme.bgElevated,
                          },
                        ]}
                      >
                        <Text style={{ fontSize: 12, fontWeight: '700', color: active ? theme.sage : theme.text }}>
                          {p.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={styles.row}>
                  <View style={{ flex: 1 }}>
                    <AppInput label="Fee ($)" keyboardType="numeric" value={amount} onChangeText={setAmount} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <AppInput label="Days" keyboardType="numeric" value={days} onChangeText={setDays} />
                  </View>
                </View>

                <View style={styles.row}>
                  <View style={{ flex: 1 }}>
                    <AppInput
                      label="Method"
                      placeholder="UPI / Card / Bank"
                      value={paymentMethod}
                      onChangeText={setPaymentMethod}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <AppInput
                      label="Reference #"
                      placeholder="Optional receipt ID"
                      value={paymentRef}
                      onChangeText={setPaymentRef}
                    />
                  </View>
                </View>

                <AppInput
                  label="Notes"
                  placeholder="e.g. Annual fee paid via bank transfer"
                  value={notes}
                  onChangeText={setNotes}
                />

                <AppButton
                  label="Renew & Record Payment"
                  loading={busyAction === 'renew'}
                  disabled={Boolean(busyAction)}
                  onPress={() => runAction('renew', 'Subscription renewed & payment recorded')}
                />

                <View style={styles.row}>
                  <View style={{ flex: 1 }}>
                    <AppButton
                      label="Extend Trial (+14d)"
                      variant="secondary"
                      loading={busyAction === 'extend_trial'}
                      disabled={Boolean(busyAction)}
                      onPress={() => runAction('extend_trial', 'Trial extended')}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    {client.is_active ? (
                      <AppButton
                        label="Deactivate"
                        variant="danger"
                        loading={busyAction === 'disable'}
                        disabled={Boolean(busyAction)}
                        onPress={() => runAction('disable', 'Institution deactivated')}
                      />
                    ) : (
                      <AppButton
                        label="Reactivate"
                        variant="terracotta"
                        loading={busyAction === 'reactivate'}
                        disabled={Boolean(busyAction)}
                        onPress={() => runAction('reactivate', 'Institution reactivated')}
                      />
                    )}
                  </View>
                </View>
              </EditorialCard>

              <EditorialCard style={styles.card}>
                <Text style={[styles.sectionTitle, { color: theme.text }]}>
                  Payment & Renewal History ({payments.length})
                </Text>
                {payments.length === 0 ? (
                  <Text style={[styles.metaText, { color: theme.textMuted }]}>
                    No payments or renewals recorded yet.
                  </Text>
                ) : (
                  payments.map((pay, idx) => (
                    <View
                      key={pay.id}
                      style={[
                        styles.payRow,
                        idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 13, fontWeight: '700', color: theme.text }}>
                          {getPlanPolicy(pay.plan).label} · +{pay.period_days}d
                        </Text>
                        <Text style={{ fontSize: 11.5, color: theme.textMuted }}>
                          {pay.payment_method}
                          {pay.payment_ref ? ` · Ref: ${pay.payment_ref}` : ''}
                          {pay.notes ? ` · ${pay.notes}` : ''}
                        </Text>
                        <Text style={{ fontSize: 10.5, color: theme.textSubtle, fontFamily: TYPOGRAPHY.mono }}>
                          {pay.created_at}
                        </Text>
                      </View>
                      <Text style={{ fontSize: 14, fontWeight: '700', color: theme.sage }}>
                        ${Number(pay.amount || 0).toFixed(0)}
                      </Text>
                    </View>
                  ))
                )}
              </EditorialCard>
            </>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.md,
    borderBottomWidth: 1,
    gap: SPACING.md,
  },
  title: { fontSize: 17, fontWeight: '700' },
  subtitle: { fontSize: 12, marginTop: 2 },
  closeBtn: { padding: 4 },
  content: {
    padding: SPACING.xl,
    gap: SPACING.lg,
    paddingBottom: SPACING.xxl,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
  card: { gap: SPACING.md },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { fontSize: 15, fontWeight: '700' },
  metaText: { fontSize: 12.5 },
  statsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.xs },
  statChip: {
    fontSize: 11.5,
    fontWeight: '600',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.pill,
    overflow: 'hidden',
  },
  planGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.xs },
  planChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADII.md,
    borderWidth: 1,
  },
  row: { flexDirection: 'row', gap: SPACING.sm },
  payRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: SPACING.sm,
    gap: SPACING.sm,
  },
});
