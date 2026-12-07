import React, { useState } from 'react';
import { Alert, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@contexts/AuthContext';
import { useToast } from '@contexts/ToastContext';
import { api, type UserRole } from '@lib/api-client';
import { getPlanPolicy } from '@lib/plan-policies';
import {
  AppInput,
  EditorialCard,
  ScreenContainer,
  StatusBadge,
} from '@ui/Primitives';
import { NativeActionButton } from '@ui/NativeControls';
import { ScreenHeader } from '@ui/ScreenHeader';
import { ListSkeleton } from '@ui/Skeleton';
import { BulkCsvCard } from '@components/people/BulkCsvCard';
import { ParentLinkCard } from '@components/people/ParentLinkCard';
import { RADII, SPACING, TYPOGRAPHY, useTheme } from '@theme/tokens';

export default function PeopleDirectoryScreen() {
  const { user, isAdmin, isSuperAdmin, hasPermission, institutionSubscription } = useAuth();
  const { showToast } = useToast();
  const canManageInstitution = isAdmin || isSuperAdmin;
  const planPolicy = getPlanPolicy(institutionSubscription?.subscriptionPlan);
  const canBulkCsv = isSuperAdmin || planPolicy.bulkCsvImport;
  const canToggleStatus = canManageInstitution || hasPermission('manage_student_status');
  const theme = useTheme();
  const queryClient = useQueryClient();

  const [newEmail, setNewEmail] = useState('');
  const [newFirst, setNewFirst] = useState('');
  const [newLast, setNewLast] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('student');
  const [addingUser, setAddingUser] = useState(false);
  const [createdCreds, setCreatedCreds] = useState<{
    email: string;
    temporaryPassword: string;
    role: string;
  } | null>(null);

  const usersQuery = useQuery({
    queryKey: ['users'],
    queryFn: () => api.listUsers(),
  });

  const handleOnboardUser = async () => {
    if (!newEmail.trim() || !newFirst.trim()) {
      showToast({ type: 'error', title: 'Missing details', message: 'First name and email are required.' });
      return;
    }
    setAddingUser(true);
    try {
      const assignedRole: UserRole = canManageInstitution ? newRole : 'student';
      const res = await api.createUser({
        email: newEmail.trim(),
        firstName: newFirst.trim(),
        lastName: newLast.trim(),
        role: assignedRole,
      });
      setCreatedCreds({
        email: res.email,
        temporaryPassword: res.temporaryPassword,
        role: res.role,
      });
      setNewEmail('');
      setNewFirst('');
      setNewLast('');
      showToast({ type: 'success', title: 'Member added', message: 'One-time credentials generated.' });
      queryClient.invalidateQueries({ queryKey: ['users'] });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Onboarding failed',
        message: err instanceof Error ? err.message : 'Failed to add member',
      });
    } finally {
      setAddingUser(false);
    }
  };

  const handleShareCreds = async () => {
    if (!createdCreds) return;
    await Share.share({
      message: `Your EdAI ${createdCreds.role} account is ready.\nEmail: ${createdCreds.email}\nTemporary Password: ${createdCreds.temporaryPassword}\nYou will be asked to set a new password on your first sign-in.`,
    });
  };

  const handleToggleStatus = async (targetId: string, nextActive: boolean) => {
    try {
      await api.setUserStatus(targetId, nextActive);
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['institution-analytics'] });
      showToast({
        type: 'success',
        title: nextActive ? 'Member activated' : 'Member disabled',
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Action failed',
        message: err instanceof Error ? err.message : 'Could not update status',
      });
    }
  };

  const handleDeleteMember = (targetId: string, label: string) => {
    Alert.alert('Remove Member', `Permanently delete ${label}? This action is logged.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.deleteUser(targetId);
            queryClient.invalidateQueries({ queryKey: ['users'] });
            queryClient.invalidateQueries({ queryKey: ['institution-analytics'] });
            showToast({ type: 'success', title: 'Member removed' });
          } catch (err) {
            showToast({
              type: 'error',
              title: 'Delete failed',
              message: err instanceof Error ? err.message : 'Could not delete member',
            });
          }
        },
      },
    ]);
  };

  const roleChoices: UserRole[] = canManageInstitution
    ? ['student', 'teacher', 'parent']
    : ['student', 'parent'];
  const users = usersQuery.data?.users || [];

  return (
    <ScreenContainer keyboardAware maxWidth={1020}>
      <ScreenHeader
        title={canManageInstitution ? 'People & Onboarding' : 'Students'}
        subtitle={
          canManageInstitution
            ? 'Add faculty or students with unique one-time credentials.'
            : 'Add students with unique one-time credentials.'
        }
      />

      {createdCreds ? (
        <EditorialCard style={[styles.credsCard, { borderColor: theme.sage }]}>
          <View style={styles.rowBetween}>
            <StatusBadge label="One-Time Credentials" tone="sage" />
            <Pressable onPress={() => setCreatedCreds(null)} hitSlop={8}>
              <Ionicons name="close" size={18} color={theme.textMuted} />
            </Pressable>
          </View>
          <Text style={[styles.credsText, { color: theme.text }]}>{createdCreds.email}</Text>
          <View style={[styles.pwBox, { backgroundColor: theme.bgElevated }]}>
            <Text style={[styles.pwLabel, { color: theme.textMuted }]}>Temporary Password</Text>
            <Text style={[styles.pwValue, { color: theme.text, fontFamily: TYPOGRAPHY.mono }]}>
              {createdCreds.temporaryPassword}
            </Text>
          </View>
          <NativeActionButton title="Share Credentials" onPress={handleShareCreds} />
        </EditorialCard>
      ) : null}

      <EditorialCard style={styles.card}>
        <View style={styles.titleIconRow}>
          <Ionicons name="person-add-outline" size={18} color={theme.sage} />
          <Text style={[styles.cardTitle, { color: theme.text }]}>
            {canManageInstitution ? 'Add Member' : 'Add Student'}
          </Text>
        </View>

        {roleChoices.length > 1 ? (
          <View style={styles.roleRow}>
            {roleChoices.map((r) => {
              const active = newRole === r;
              return (
                <Pressable
                  key={r}
                  onPress={() => setNewRole(r)}
                  style={[
                    styles.roleChip,
                    {
                      borderColor: active ? theme.sage : theme.borderStrong,
                      backgroundColor: active ? theme.sageSoft : theme.bgElevated,
                    },
                  ]}
                >
                  <Text style={[styles.roleText, { color: active ? theme.sage : theme.text }]}>
                    {r === 'teacher' ? 'Teacher' : r === 'parent' ? 'Parent' : 'Student'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        <View style={styles.roleRow}>
          <View style={{ flex: 1 }}>
            <AppInput placeholder="First name" value={newFirst} onChangeText={setNewFirst} />
          </View>
          <View style={{ flex: 1 }}>
            <AppInput placeholder="Last name" value={newLast} onChangeText={setNewLast} />
          </View>
        </View>
        <AppInput
          placeholder="Email address"
          autoCapitalize="none"
          keyboardType="email-address"
          value={newEmail}
          onChangeText={setNewEmail}
        />
        <NativeActionButton
          title={addingUser ? 'Creating…' : 'Generate Invite & Create'}
          loading={addingUser}
          onPress={handleOnboardUser}
        />
      </EditorialCard>

      {canBulkCsv ? (
        <BulkCsvCard
          onDone={() => {
            queryClient.invalidateQueries({ queryKey: ['users'] });
            queryClient.invalidateQueries({ queryKey: ['institution-analytics'] });
          }}
        />
      ) : (
        <EditorialCard style={styles.card}>
          <View style={styles.titleIconRow}>
            <Ionicons name="lock-closed-outline" size={18} color={theme.textSubtle} />
            <Text style={[styles.cardTitle, { color: theme.text }]}>Bulk CSV Student Import</Text>
          </View>
          <Text style={{ fontSize: 12.5, color: theme.textMuted }}>
            Bulk CSV onboarding requires Campus Yearly or Institution Enterprise (current: {planPolicy.label}).
          </Text>
        </EditorialCard>
      )}

      <ParentLinkCard users={users} />

      <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>
        Directory ({users.length})
      </Text>

      {usersQuery.isLoading ? (
        <ListSkeleton rows={4} />
      ) : (
        <EditorialCard style={styles.listCard}>
          {users.map((u, idx) => (
            <View
              key={u.id}
              style={[
                styles.listRow,
                idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
              ]}
            >
              <View style={[styles.avatar, { backgroundColor: theme.sageSoft }]}>
                <Text style={[styles.avatarText, { color: theme.sage }]}>
                  {(u.first_name?.[0] || 'U').toUpperCase()}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.memberName, { color: theme.text }]}>
                  {u.first_name} {u.last_name}
                </Text>
                <Text style={[styles.memberEmail, { color: theme.textMuted }]}>{u.email}</Text>
              </View>
              <View style={styles.memberActions}>
                <StatusBadge
                  label={u.is_active ? u.role : `${u.role} · disabled`}
                  tone={u.is_active ? 'sage' : 'danger'}
                />
                {canToggleStatus && u.id !== user?.id && (canManageInstitution || u.role === 'student') ? (
                  <View style={styles.iconActions}>
                    <Pressable
                      onPress={() => handleToggleStatus(u.id, !u.is_active)}
                      hitSlop={6}
                      style={[styles.miniBtn, { backgroundColor: theme.bgElevated }]}
                    >
                      <Ionicons
                        name={u.is_active ? 'pause-circle-outline' : 'play-circle-outline'}
                        size={17}
                        color={u.is_active ? theme.amber : theme.terracotta}
                      />
                    </Pressable>
                    <Pressable
                      onPress={() => handleDeleteMember(u.id, `${u.first_name} ${u.last_name}`)}
                      hitSlop={6}
                      style={[styles.miniBtn, { backgroundColor: theme.dangerSoft }]}
                    >
                      <Ionicons name="trash-outline" size={16} color={theme.danger} />
                    </Pressable>
                  </View>
                ) : null}
              </View>
            </View>
          ))}
        </EditorialCard>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  credsCard: {
    gap: SPACING.sm,
    borderWidth: 1.5,
  },
  credsText: {
    fontSize: 14,
    fontWeight: '600',
  },
  pwBox: {
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: 2,
  },
  pwLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  pwValue: {
    fontSize: 16,
    fontWeight: '700',
  },
  card: {
    gap: SPACING.sm,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  titleIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  roleRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  roleChip: {
    flex: 1,
    minHeight: 40,
    borderRadius: RADII.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleText: {
    fontSize: 13,
    fontWeight: '600',
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  listCard: {
    padding: 0,
    overflow: 'hidden',
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 14,
    fontWeight: '700',
  },
  memberName: {
    fontSize: 14,
    fontWeight: '600',
  },
  memberEmail: {
    fontSize: 12,
  },
  memberActions: {
    alignItems: 'flex-end',
    gap: 6,
  },
  iconActions: {
    flexDirection: 'row',
    gap: 6,
  },
  miniBtn: {
    width: 30,
    height: 30,
    borderRadius: RADII.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
