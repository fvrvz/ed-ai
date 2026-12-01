import React, { useState } from 'react';
import { Alert, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { api } from '@lib/api-client';
import {
  AppInput,
  EditorialCard,
  ScreenContainer,
  SectionHeading,
  StatusBadge,
} from '@ui/Primitives';
import { NativeActionButton } from '@ui/NativeControls';
import { ProfileAppearanceSection } from '@components/settings/ProfileAppearanceSection';
import { RADII, SPACING, TYPOGRAPHY, useTheme } from '@theme/tokens';

export default function SuperAdminHomeScreen() {
  const theme = useTheme();
  const queryClient = useQueryClient();

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminFirstName, setAdminFirstName] = useState('');
  const [creating, setCreating] = useState(false);
  const [adminCreds, setAdminCreds] = useState<{ email: string; password: string } | null>(null);

  const clientsQuery = useQuery({
    queryKey: ['clients'],
    queryFn: () => api.listClients(),
  });

  const handleCreateClient = async () => {
    if (!name.trim() || !code.trim()) {
      Alert.alert('Missing Details', 'Institution name and code are required.');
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
      queryClient.invalidateQueries({ queryKey: ['clients'] });
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to create institution');
    } finally {
      setCreating(false);
    }
  };

  return (
    <ScreenContainer keyboardAware>
      <SectionHeading
        title="Institutions"
        subtitle="Onboard institutions and provision their administrator accounts."
      />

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

      <EditorialCard style={styles.card}>
        <View style={styles.titleRow}>
          <Ionicons name="business-outline" size={18} color={theme.sage} />
          <Text style={[styles.cardTitle, { color: theme.text }]}>New Institution</Text>
        </View>
        <AppInput
          label="Institution Name"
          placeholder="Delhi Public School"
          value={name}
          onChangeText={setName}
        />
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
          title={creating ? 'Creating…' : 'Onboard Institution'}
          loading={creating}
          onPress={handleCreateClient}
        />
      </EditorialCard>

      {(clientsQuery.data?.clients || []).map((c) => (
        <EditorialCard key={c.id} style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.clientName, { color: theme.text }]}>{c.name}</Text>
            <Text style={[styles.clientMeta, { color: theme.textMuted, fontFamily: TYPOGRAPHY.mono }]}>
              {c.code} · {c.user_count} members · {c.course_count} courses
            </Text>
          </View>
          <StatusBadge label={c.is_active ? 'Active' : 'Inactive'} tone="sage" />
        </EditorialCard>
      ))}

      <ProfileAppearanceSection />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: SPACING.sm,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  clientName: {
    fontSize: 15,
    fontWeight: '700',
  },
  clientMeta: {
    fontSize: 12,
    marginTop: 2,
  },
  pwBox: {
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  pwValue: {
    fontSize: 15,
    fontWeight: '700',
  },
});
