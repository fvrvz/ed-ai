import React, { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../../contexts/AuthContext';
import { api, type UserRole } from '../../../lib/api-client';
import {
  AppInput,
  EditorialCard,
  ScreenContainer,
  SectionHeading,
  StatusBadge,
} from '../../../components/ui/Primitives';
import { NativeActionButton, NativeSwitch } from '../../../components/ui/NativeControls';
import { ProfileAppearanceSection } from '../../../components/settings/ProfileAppearanceSection';
import { RADII, SPACING, useTheme } from '../../../theme/tokens';

export default function AdminSettingsScreen() {
  const { isAdmin, isSuperAdmin } = useAuth();
  const canManageInstitution = isAdmin || isSuperAdmin;
  const theme = useTheme();
  const queryClient = useQueryClient();

  const [instName, setInstName] = useState('');
  const [savingInst, setSavingInst] = useState(false);

  const [groqKey, setGroqKey] = useState('');
  const [modelName, setModelName] = useState('llama-3.3-70b-versatile');
  const [socraticDefault, setSocraticDefault] = useState(false);
  const [savingAi, setSavingAi] = useState(false);

  const [newEmail, setNewEmail] = useState('');
  const [newFirst, setNewFirst] = useState('');
  const [newLast, setNewLast] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('student');
  const [addingUser, setAddingUser] = useState(false);

  const institutionQuery = useQuery({
    queryKey: ['institution'],
    queryFn: () => api.getInstitution(),
    enabled: canManageInstitution,
  });

  const settingsQuery = useQuery({
    queryKey: ['settings'],
    queryFn: () => api.getSettings(),
    enabled: canManageInstitution,
  });

  const usersQuery = useQuery({
    queryKey: ['users'],
    queryFn: () => api.listUsers(),
  });

  useEffect(() => {
    if (institutionQuery.data?.institution?.name) {
      setInstName(institutionQuery.data.institution.name);
    }
  }, [institutionQuery.data?.institution?.name]);

  useEffect(() => {
    if (settingsQuery.data) {
      setModelName(settingsQuery.data.groqModelName || 'llama-3.3-70b-versatile');
      setSocraticDefault(Boolean(settingsQuery.data.socraticDefault));
    }
  }, [settingsQuery.data]);

  const handleSaveInstitution = async () => {
    if (!instName.trim()) return;
    setSavingInst(true);
    try {
      await api.updateInstitution(instName.trim());
      queryClient.invalidateQueries({ queryKey: ['institution'] });
      Alert.alert('Saved', 'Institution details updated.');
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to update institution');
    } finally {
      setSavingInst(false);
    }
  };

  const handleSaveAi = async () => {
    setSavingAi(true);
    try {
      await api.updateSettings({
        groqApiKey: groqKey.trim() || undefined,
        groqModelName: modelName.trim(),
        socraticDefault,
      });
      setGroqKey('');
      queryClient.invalidateQueries({ queryKey: ['settings'] });
      Alert.alert('Saved', 'AI provider settings updated.');
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSavingAi(false);
    }
  };

  const handleOnboardUser = async () => {
    if (!newEmail.trim() || !newFirst.trim()) {
      Alert.alert('Missing Details', 'First name and email are required.');
      return;
    }
    setAddingUser(true);
    try {
      const assignedRole: UserRole = canManageInstitution ? newRole : 'student';
      await api.createUser({
        email: newEmail.trim(),
        password: 'Edai@2026',
        firstName: newFirst.trim(),
        lastName: newLast.trim(),
        role: assignedRole,
      });
      setNewEmail('');
      setNewFirst('');
      setNewLast('');
      queryClient.invalidateQueries({ queryKey: ['users'] });
      Alert.alert(
        'Member Added',
        'Temporary password is Edai@2026. They will be prompted to set a new password on first sign-in.',
      );
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to onboard member');
    } finally {
      setAddingUser(false);
    }
  };

  const roleChoices: UserRole[] = canManageInstitution ? ['student', 'teacher'] : ['student'];

  return (
    <ScreenContainer keyboardAware>
      <SectionHeading
        title="Settings"
        subtitle={
          canManageInstitution
            ? 'Institution details, AI provider keys, appearance, and member onboarding.'
            : 'Student onboarding, appearance, and account settings.'
        }
      />

      <ProfileAppearanceSection />

      {canManageInstitution ? (
        <>
          <EditorialCard style={styles.card}>
            <View style={styles.rowBetween}>
              <View style={styles.titleIconRow}>
                <Ionicons name="business-outline" size={18} color={theme.sage} />
                <Text style={[styles.cardTitle, { color: theme.text }]}>Institution Details</Text>
              </View>
              {institutionQuery.data?.institution?.code ? (
                <StatusBadge label={`Code: ${institutionQuery.data.institution.code}`} tone="sage" />
              ) : null}
            </View>
            <AppInput
              label="Institution Name"
              placeholder="e.g. Delhi Public School"
              value={instName}
              onChangeText={setInstName}
            />
            <NativeActionButton
              title={savingInst ? 'Saving…' : 'Update Institution'}
              loading={savingInst}
              onPress={handleSaveInstitution}
            />
          </EditorialCard>

          <EditorialCard style={styles.card}>
            <View style={styles.rowBetween}>
              <View style={styles.titleIconRow}>
                <Ionicons name="key-outline" size={18} color={theme.sage} />
                <Text style={[styles.cardTitle, { color: theme.text }]}>AI Provider Settings</Text>
              </View>
              <StatusBadge
                label={settingsQuery.data?.hasGroqKey ? `Active ${settingsQuery.data.groqKeyMasked}` : 'Not Set'}
                tone={settingsQuery.data?.hasGroqKey ? 'sage' : 'amber'}
              />
            </View>
            <AppInput
              label="API Key"
              placeholder="Enter new key to update"
              secureTextEntry
              value={groqKey}
              onChangeText={setGroqKey}
            />
            <AppInput label="Model Name" value={modelName} onChangeText={setModelName} />
            <NativeSwitch
              label="Default Socratic Mode"
              subtitle="Guide students with hints before direct answers"
              value={socraticDefault}
              onValueChange={setSocraticDefault}
            />
            <NativeActionButton
              title={savingAi ? 'Saving…' : 'Save AI Settings'}
              loading={savingAi}
              onPress={handleSaveAi}
            />
          </EditorialCard>
        </>
      ) : null}

      <EditorialCard style={styles.card}>
        <View style={styles.titleIconRow}>
          <Ionicons name="person-add-outline" size={18} color={theme.sage} />
          <Text style={[styles.cardTitle, { color: theme.text }]}>
            {canManageInstitution ? 'Onboard Faculty or Student' : 'Onboard Student'}
          </Text>
        </View>
        <Text style={[styles.helperText, { color: theme.textMuted }]}>
          New members start with temporary password Edai@2026 and must reset it on first login.
        </Text>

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
                    {r === 'teacher' ? 'Teacher' : 'Student'}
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
          title={addingUser ? 'Adding…' : 'Create Member Account'}
          loading={addingUser}
          onPress={handleOnboardUser}
        />
      </EditorialCard>

      {(usersQuery.data?.users || []).map((u) => (
        <EditorialCard key={u.id} style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.memberName, { color: theme.text }]}>
              {u.first_name} {u.last_name}
            </Text>
            <Text style={[styles.memberEmail, { color: theme.textMuted }]}>{u.email}</Text>
          </View>
          <StatusBadge label={u.role} tone="sage" />
        </EditorialCard>
      ))}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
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
  helperText: {
    fontSize: 12,
    lineHeight: 17,
  },
  roleRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  roleChip: {
    flex: 1,
    minHeight: 38,
    borderRadius: RADII.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleText: {
    fontSize: 13,
    fontWeight: '600',
  },
  memberName: {
    fontSize: 14,
    fontWeight: '600',
  },
  memberEmail: {
    fontSize: 12,
  },
});
