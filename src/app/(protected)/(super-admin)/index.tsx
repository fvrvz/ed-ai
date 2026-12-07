import React, { useState } from 'react';
import { Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { useToast } from '@contexts/ToastContext';
import { api } from '@lib/api-client';
import { getPlanPolicy } from '@lib/plan-policies';
import { AppInput, EditorialCard, ScreenContainer, StatusBadge } from '@ui/Primitives';
import { FadeInView, triggerLayoutTransition } from '@ui/Motion';
import { NativeActionButton } from '@ui/NativeControls';
import { ListSkeleton, MetricGridSkeleton } from '@ui/Skeleton';
import { MetricTile } from '@components/dashboard/MetricTile';
import { VerticalBarChartCard } from '@components/analytics/VerticalBarChartCard';
import { LineAreaChartCard } from '@components/analytics/LineAreaChartCard';
import { ClientManageModal } from '@components/super-admin/ClientManageModal';
import { UserMenuButton } from '@components/navigation/UserMenuButton';
import { useIsDesktopWeb } from '@components/layout/ResponsiveWebShell';
import { RADII, SPACING, TYPOGRAPHY, useTheme } from '@theme/tokens';

export default function SuperAdminHomeScreen() {
  const theme = useTheme();
  const isDesktopWeb = useIsDesktopWeb();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminFirstName, setAdminFirstName] = useState('');
  const [creating, setCreating] = useState(false);
  const [adminCreds, setAdminCreds] = useState<{ email: string; password: string } | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'trial' | 'disabled'>('all');
  const [managingClientId, setManagingClientId] = useState<string | null>(null);

  const clientsQuery = useQuery({
    queryKey: ['clients'],
    queryFn: () => api.listClients(),
  });

  const clients = clientsQuery.data?.clients || [];
  const filteredClients = clients.filter((c) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q || c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q);
    if (!matchesSearch) return false;
    if (statusFilter === 'active') return Boolean(c.is_active) && c.subscription_status === 'active';
    if (statusFilter === 'trial') return Boolean(c.is_active) && c.subscription_status === 'trial';
    if (statusFilter === 'disabled') return !c.is_active || c.subscription_status === 'disabled' || c.subscription_status === 'expired';
    return true;
  });
  const totalMembers = clients.reduce((sum, c) => sum + (c.user_count || 0), 0);
  const totalCourses = clients.reduce((sum, c) => sum + (c.course_count || 0), 0);
  const activeCount = clients.filter((c) => c.is_active).length;

  const handleCreateClient = async () => {
    if (!name.trim() || !code.trim()) {
      showToast({ type: 'error', title: 'Institution name and code are required' });
      return;
    }
    setCreating(true);
    try {
      const res = await api.createClient({
        name: name.trim(),
        code: code.trim(),
        adminEmail: adminEmail.trim() || undefined,
        adminFirstName: adminFirstName.trim() || undefined,
      });
      if (res.adminTempPassword && adminEmail.trim()) {
        setAdminCreds({ email: adminEmail.trim(), password: res.adminTempPassword });
      }
      setName('');
      setCode('');
      setAdminEmail('');
      setAdminFirstName('');
      setShowCreate(false);
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      showToast({ type: 'success', title: 'Institution onboarded' });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Onboarding failed',
        message: err instanceof Error ? err.message : 'Failed to create institution',
      });
    } finally {
      setCreating(false);
    }
  };

  return (
    <ScreenContainer keyboardAware>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.eyebrow, { color: theme.textMuted }]}>Platform Control</Text>
          <Text style={[styles.greeting, { color: theme.text }]}>Institutions</Text>
        </View>
        <View style={styles.headerActions}>
          <View style={styles.newBtnWrap}>
            <NativeActionButton
              title={showCreate ? 'Close' : '+ New'}
              variant="secondary"
              onPress={() => {
                triggerLayoutTransition();
                setShowCreate((p) => !p);
              }}
            />
          </View>
          {!isDesktopWeb ? <UserMenuButton /> : null}
        </View>
      </View>

      <FadeInView delay={40}>
        <View style={[styles.heroCard, { backgroundColor: theme.mode === 'dark' ? '#1E2433' : '#0F172A' }]}>
          <View style={styles.heroPill}>
            <Ionicons name="globe-outline" size={12} color="#A5B4FC" />
            <Text style={styles.heroPillText}>Platform Overview</Text>
          </View>
          <Text style={styles.heroMetric}>{clients.length} Institutions</Text>
          <Text style={styles.heroSub}>
            {totalMembers} total members · {totalCourses} active courses
          </Text>
        </View>
      </FadeInView>

      {clientsQuery.isLoading ? (
        <MetricGridSkeleton />
      ) : (
        <FadeInView delay={80}>
          <View style={styles.grid}>
            <MetricTile label="Institutions" value={clients.length} icon="business-outline" tone="accent" />
            <MetricTile label="Active" value={activeCount} icon="checkmark-circle-outline" tone="teal" />
            <MetricTile label="Members" value={totalMembers} icon="people-outline" tone="amber" />
            <MetricTile label="Courses" value={totalCourses} icon="book-outline" tone="accent" />
          </View>
        </FadeInView>
      )}

      {clients.length > 0 ? (
        <FadeInView delay={120}>
          <View style={isDesktopWeb ? { flexDirection: 'row', gap: SPACING.md, alignItems: 'stretch' } : { gap: SPACING.md }}>
            <View style={isDesktopWeb ? { flex: 1 } : undefined}>
              <VerticalBarChartCard
                title="Members by Institution"
                subtitle="Tap a column to inspect"
                data={clients.slice(0, 5).map((c) => ({
                  label: c.code,
                  value: c.user_count,
                  color: theme.sage,
                }))}
              />
            </View>
            <View style={isDesktopWeb ? { flex: 1 } : undefined}>
              <LineAreaChartCard
                title="Courses Across Institutions"
                subtitle="Active course distribution"
                color={theme.terracotta}
                points={clients.slice(0, 6).map((c) => ({
                  label: c.code,
                  value: c.course_count,
                }))}
              />
            </View>
          </View>
        </FadeInView>
      ) : null}

      {adminCreds ? (
        <EditorialCard style={[styles.card, { borderColor: theme.sage, borderWidth: 1.5 }]}>
          <View style={styles.rowBetween}>
            <StatusBadge label="Admin Credentials" tone="sage" />
            <Pressable onPress={() => setAdminCreds(null)} hitSlop={8}>
              <Ionicons name="close" size={18} color={theme.textMuted} />
            </Pressable>
          </View>
          <Text style={[styles.clientName, { color: theme.text }]}>{adminCreds.email}</Text>
          <View style={[styles.pwBox, { backgroundColor: theme.bgElevated }]}>
            <Text style={[styles.pwValue, { color: theme.text, fontFamily: TYPOGRAPHY.mono }]}>
              {adminCreds.password}
            </Text>
          </View>
          <NativeActionButton
            title="Share Credentials"
            onPress={() =>
              Share.share({
                message: `Your EdAI Institution Admin account is ready.\nEmail: ${adminCreds.email}\nTemporary Password: ${adminCreds.password}\nYou will be asked to set a new password on your first sign-in.`,
              })
            }
          />
        </EditorialCard>
      ) : null}

      {showCreate ? (
        <EditorialCard style={[styles.card, isDesktopWeb && { maxWidth: 680 }]}>
          <View style={styles.titleRow}>
            <Ionicons name="business-outline" size={18} color={theme.sage} />
            <Text style={[styles.cardTitle, { color: theme.text }]}>Onboard Institution</Text>
          </View>
          <AppInput label="Institution Name" placeholder="Delhi Public School" value={name} onChangeText={setName} />
          <AppInput
            label="Institution Code"
            placeholder="DPS2026"
            autoCapitalize="characters"
            value={code}
            onChangeText={setCode}
          />
          <AppInput
            label="Admin Name (Optional)"
            placeholder="Principal / Admin Name"
            value={adminFirstName}
            onChangeText={setAdminFirstName}
          />
          <AppInput
            label="Admin Email (Optional)"
            placeholder="admin@school.edu"
            autoCapitalize="none"
            keyboardType="email-address"
            value={adminEmail}
            onChangeText={setAdminEmail}
          />
          <NativeActionButton
            title={creating ? 'Creating…' : 'Create Institution'}
            loading={creating}
            onPress={handleCreateClient}
          />
        </EditorialCard>
      ) : null}

      <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>Directory</Text>

      {clientsQuery.isLoading ? (
        <ListSkeleton rows={3} />
      ) : (
        <>
          <View style={isDesktopWeb ? { flexDirection: 'row', alignItems: 'center', gap: SPACING.md } : { gap: SPACING.sm }}>
            <View style={isDesktopWeb ? { flex: 1, maxWidth: 420 } : undefined}>
              <AppInput
                placeholder="Search institutions by name or code..."
                value={search}
                onChangeText={setSearch}
              />
            </View>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.xs }}>
          {(['all', 'active', 'trial', 'disabled'] as const).map((f) => {
            const active = statusFilter === f;
            return (
              <Pressable
                key={f}
                onPress={() => setStatusFilter(f)}
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                  borderRadius: RADII.pill,
                  backgroundColor: active ? theme.sageSoft : theme.bgElevated,
                  borderWidth: 1,
                  borderColor: active ? theme.sage : theme.border,
                }}
              >
                <Text style={{ fontSize: 11.5, fontWeight: '700', color: active ? theme.sage : theme.textMuted }}>
                  {f === 'all' ? `All (${clients.length})` : f === 'disabled' ? 'Expired / Disabled' : f.toUpperCase()}
                </Text>
              </Pressable>
            );
          })}
            </View>
          </View>

        <EditorialCard style={styles.listCard}>
          {filteredClients.length === 0 ? (
            <View style={{ padding: SPACING.lg, alignItems: 'center' }}>
              <Text style={{ color: theme.textMuted, fontSize: 13 }}>No matching institutions found.</Text>
            </View>
          ) : (
            filteredClients.map((c, idx) => {
              const policy = getPlanPolicy(c.subscription_plan);
              const expDate =
                c.subscription_status === 'trial' ? c.trial_ends_at : c.subscription_ends_at;
              return (
                <Pressable
                  key={c.id}
                  onPress={() => setManagingClientId(c.id)}
                  style={[
                    styles.listRow,
                    idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
                  ]}
                >
                  <View style={[styles.instIcon, { backgroundColor: theme.sageSoft }]}>
                    <Text style={[styles.instInitial, { color: theme.sage }]}>
                      {(c.name?.[0] || 'I').toUpperCase()}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.clientName, { color: theme.text }]}>{c.name}</Text>
                    <Text style={[styles.clientMeta, { color: theme.textMuted, fontFamily: TYPOGRAPHY.mono }]}>
                      {c.code} · {c.user_count} members · {c.course_count} courses
                    </Text>
                    <Text style={[styles.clientMeta, { color: theme.textMuted }]}>
                      {policy.label}
                      {expDate ? ` · Ends ${expDate.slice(0, 10)}` : ''}
                      {(c.total_paid ?? 0) > 0 ? ` · $${c.total_paid} paid` : ''}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 6 }}>
                    <StatusBadge
                      label={c.is_active ? (c.subscription_status === 'trial' ? 'Trial' : 'Active') : 'Disabled'}
                      tone={c.is_active ? 'sage' : 'terracotta'}
                    />
                    <Text style={{ fontSize: 11, fontWeight: '700', color: theme.sage }}>
                      Manage ›
                    </Text>
                  </View>
                </Pressable>
              );
            })
          )}
        </EditorialCard>
        </>
      )}
      <ClientManageModal
        clientId={managingClientId}
        visible={Boolean(managingClientId)}
        onClose={() => setManagingClientId(null)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  eyebrow: { fontSize: 12, fontWeight: '600' },
  greeting: { fontSize: 28, fontWeight: '700', letterSpacing: -0.6, marginTop: 2 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  newBtnWrap: { width: 84 },
  heroCard: { borderRadius: RADII.xl, padding: SPACING.xl, gap: SPACING.xs },
  heroPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.1)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.pill,
  },
  heroPillText: { color: '#E0E7FF', fontSize: 11, fontWeight: '600' },
  heroMetric: { color: '#FFFFFF', fontSize: 26, fontWeight: '700', letterSpacing: -0.5, marginTop: 4 },
  heroSub: { color: '#94A3B8', fontSize: 13 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.md },
  card: { gap: SPACING.sm },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs },
  cardTitle: { fontSize: 15, fontWeight: '700' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.sm },
  sectionLabel: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.7 },
  listCard: { padding: 0, overflow: 'hidden' },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, paddingHorizontal: SPACING.lg, paddingVertical: SPACING.md },
  instIcon: { width: 38, height: 38, borderRadius: RADII.sm, alignItems: 'center', justifyContent: 'center' },
  instInitial: { fontSize: 15, fontWeight: '700' },
  clientName: { fontSize: 15, fontWeight: '600' },
  clientMeta: { fontSize: 11, marginTop: 2 },
  pwBox: { borderRadius: RADII.md, padding: SPACING.md },
  pwValue: { fontSize: 15, fontWeight: '700' },
});
