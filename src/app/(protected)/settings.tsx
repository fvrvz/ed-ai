import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@contexts/AuthContext';
import { useToast } from '@contexts/ToastContext';
import { api } from '@lib/api-client';
import { AppInput, EditorialCard, ScreenContainer, StatusBadge } from '@ui/Primitives';
import { NativeActionButton, NativeSwitch } from '@ui/NativeControls';
import { ScreenHeader } from '@ui/ScreenHeader';
import { ProfileAppearanceSection } from '@components/settings/ProfileAppearanceSection';
import { SPACING, useTheme } from '@theme/tokens';

export default function SettingsScreen() {
  const { isAdmin, isSuperAdmin } = useAuth();
  const { showToast } = useToast();
  const canManageInstitution = isAdmin || isSuperAdmin;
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
    <ScreenContainer keyboardAware>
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
                <Ionicons name="key-outline" size={18} color={theme.sage} />
                <Text style={[styles.cardTitle, { color: theme.text }]}>AI Provider</Text>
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
