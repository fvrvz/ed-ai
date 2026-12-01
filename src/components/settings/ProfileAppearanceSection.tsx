import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../contexts/AuthContext';
import { EditorialCard, StatusBadge } from '../ui/Primitives';
import { NativeActionButton } from '../ui/NativeControls';
import { ThemeSelectorCard } from '../ui/ThemeSelectorCard';
import { RADII, SPACING, useTheme } from '../../theme/tokens';

export function ProfileAppearanceSection() {
  const { user, logout } = useAuth();
  const theme = useTheme();

  const fullName = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || 'EdAI User';

  return (
    <>
      <EditorialCard style={styles.profileCard}>
        <View style={styles.profileRow}>
          <View style={[styles.avatar, { backgroundColor: theme.sageSoft }]}>
            <Ionicons name="person-outline" size={20} color={theme.sage} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[styles.name, { color: theme.text }]}>{fullName}</Text>
            <Text style={[styles.email, { color: theme.textMuted }]} numberOfLines={1}>
              {user?.email}
            </Text>
          </View>
          <StatusBadge label={user?.role || 'member'} tone="sage" />
        </View>
      </EditorialCard>

      <ThemeSelectorCard />

      <NativeActionButton title="Sign Out" variant="danger" onPress={logout} />
    </>
  );
}

const styles = StyleSheet.create({
  profileCard: {
    gap: SPACING.sm,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: {
    fontSize: 16,
    fontWeight: '700',
  },
  email: {
    fontSize: 12,
  },
});
