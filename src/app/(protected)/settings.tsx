import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { useAuth } from '@contexts/AuthContext';
import { useToast } from '@contexts/ToastContext';
import { api } from '@lib/api-client';
import { getPlanPolicy } from '@lib/plan-policies';
import { AppInput, EditorialCard, ScreenContainer, StatusBadge } from '@ui/Primitives';
import { NativeActionButton, NativeSwitch } from '@ui/NativeControls';
import { ScreenHeader } from '@ui/ScreenHeader';
import { ProfileAppearanceSection } from '@components/settings/ProfileAppearanceSection';
import { SPACING, useTheme } from '@theme/tokens';

export default function SettingsScreen() {
  const { isAdmin, isSuperAdmin, institutionSubscription } = useAuth();
  const { showToast } = useToast();
  const canManageInstitution = isAdmin || isSuperAdmin;
  const planPolicy = getPlanPolicy(institutionSubscription?.subscriptionPlan);
  const canUseCustomAiKey = isSuperAdmin || planPolicy.customAiProvider;
  const theme = useTheme();
  const queryClient = useQueryClient();

  const [instName, setInstName] = useState('');
  const [savingInst, setSavingInst] = useState(false);

  const [groqKey, setGroqKey] = useState('');
  const [modelName, setModelName] = useState('llama-3.3-70b-versatile');
  const [socraticDefault, setSocraticDefault] = useState(false);
  const [savingAi, setSavingAi] = useState(false);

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
    if (!instName.trim()) {
      showToast({ type: 'error', title: 'Institution name is required' });
      return;
    }
    setSavingInst(true);
    try {
      await api.updateInstitution(instName.trim());
      queryClient.invalidateQueries({ queryKey: ['institution'] });
      showToast({ type: 'success', title: 'Institution updated' });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Update failed',
        message: err instanceof Error ? err.message : 'Could not update institution',
      });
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
      showToast({ type: 'success', title: 'AI provider settings saved' });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Save failed',
        message: err instanceof Error ? err.message : 'Could not save settings',
      });
    } finally {
      setSavingAi(false);
    }
  };

  return (
    <ScreenContainer keyboardAware maxWidth={860}>
      <ScreenHeader
        title="Settings"
        subtitle={
          canManageInstitution
            ? 'Profile, theme, institution, and AI provider'
            : 'Profile, theme, and account'
        }
      />

      <ProfileAppearanceSection />

      {canManageInstitution ? (
        <>
          <EditorialCard style={styles.card}>
            <View style={styles.rowBetween}>
              <View style={styles.titleIconRow}>
                <Ionicons name="business-outline" size={18} color={theme.sage} />
                <Text style={[styles.cardTitle, { color: theme.text }]}>Institution</Text>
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
                <Ionicons name="ribbon-outline" size={18} color={theme.sage} />
                <Text style={[styles.cardTitle, { color: theme.text }]}>Subscription Plan</Text>
              </View>
              <StatusBadge label={planPolicy.label} tone="sage" />
            </View>
            <Text style={{ fontSize: 12.5, color: theme.textMuted, lineHeight: 18 }}>
              Students: {planPolicy.maxStudents ?? 'Unlimited'} · Teachers: {planPolicy.maxTeachers ?? 'Unlimited'} · Courses: {planPolicy.maxCourses ?? 'Unlimited'}
            </Text>
            <Text style={{ fontSize: 12, color: theme.textSubtle }}>
              Bulk CSV: {planPolicy.bulkCsvImport ? 'Included' : 'Campus+'} · Audit History: {planPolicy.auditLogs ? 'Included' : 'Campus+'} · Custom AI Key: {planPolicy.customAiProvider ? 'Included' : 'Enterprise'}
            </Text>
          </EditorialCard>

          <EditorialCard style={styles.card}>
            <View style={styles.rowBetween}>
              <View style={styles.titleIconRow}>
                <Ionicons name="key-outline" size={18} color={theme.sage} />
                <Text style={[styles.cardTitle, { color: theme.text }]}>AI Provider</Text>
              </View>
              <StatusBadge
                label={
                  !canUseCustomAiKey
                    ? 'Enterprise Only'
                    : settingsQuery.data?.hasGroqKey
                      ? `Active ${settingsQuery.data.groqKeyMasked}`
                      : 'Not Set'
                }
                tone={!canUseCustomAiKey ? 'amber' : settingsQuery.data?.hasGroqKey ? 'sage' : 'amber'}
              />
            </View>
            {canUseCustomAiKey ? (
              <AppInput
                label="API Key"
                placeholder="Enter new key to update"
                secureTextEntry
                value={groqKey}
                onChangeText={setGroqKey}
              />
            ) : (
              <Text style={{ fontSize: 12.5, color: theme.textMuted }}>
                Custom AI provider keys are available on the Institution Enterprise plan.
              </Text>
            )}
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

      <Text style={{ textAlign: 'center', fontSize: 12, color: theme.textSubtle, marginTop: SPACING.sm }}>
        EdAI · v{Constants.expoConfig?.version ?? '1.0.0'}
      </Text>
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
});
