import React, { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../../contexts/AuthContext';
import { api } from '../../../lib/api-client';
import {
  AppButton,
  AppInput,
  EditorialCard,
  ScreenContainer,
  SectionHeading,
  StatusBadge,
} from '../../../components/ui/Primitives';
import { SPACING, TYPOGRAPHY, useTheme } from '../../../theme/tokens';

export default function SuperAdminHomeScreen() {
  const { logout } = useAuth();
  const theme = useTheme();
  const queryClient = useQueryClient();

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [creating, setCreating] = useState(false);

  const clientsQuery = useQuery({
    queryKey: ['clients'],
    queryFn: () => api.listClients(),
  });

  const handleCreateClient = async () => {
    if (!name.trim() || !code.trim()) return;
    setCreating(true);
    try {
      await api.createClient(name.trim(), code.trim());
      setName('');
      setCode('');
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      Alert.alert('Onboarded', 'School / institute namespace created.');
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to create institution');
    } finally {
      setCreating(false);
    }
  };

  return (
    <ScreenContainer keyboardAware>
      <SectionHeading
        eyebrow="Platform Super Admin"
        title="Onboard Schools & Institutes"
        subtitle="Each institution gets isolated D1 tenant rows, Tigris/R2 storage, and Vectorize namespaces."
      />

      <EditorialCard style={{ gap: SPACING.sm }}>
        <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>New Institution</Text>
        <AppInput label="School / Institute Name" placeholder="Delhi Public School" value={name} onChangeText={setName} />
        <AppInput label="Join Code" placeholder="DPS2026" autoCapitalize="characters" value={code} onChangeText={setCode} />
        <AppButton label="Create Institution" loading={creating} onPress={handleCreateClient} />
      </EditorialCard>

      {(clientsQuery.data?.clients || []).map((cl) => (
        <EditorialCard key={cl.id} style={styles.rowBetween}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>{cl.name}</Text>
            <Text style={{ color: theme.textMuted, fontSize: 12, fontFamily: TYPOGRAPHY.mono }}>
              Code: {cl.code} • {cl.user_count} users • {cl.course_count} courses
            </Text>
          </View>
          <StatusBadge label={cl.is_active ? 'Active' : 'Paused'} tone={cl.is_active ? 'sage' : 'amber'} />
        </EditorialCard>
      ))}

      <AppButton label="Sign Out" variant="secondary" onPress={logout} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    flexWrap: 'wrap',
  },
});
