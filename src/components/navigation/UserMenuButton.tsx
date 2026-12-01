import React, { useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@contexts/AuthContext';
import { api } from '@lib/api-client';
import { StatusBadge } from '@ui/Primitives';
import { RADII, SPACING, useTheme } from '@theme/tokens';

export function UserMenuButton() {
  const { user, isAdmin, isTeacher, isSuperAdmin, hasPermission, logout } = useAuth();
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);

  const isStaff = isAdmin || isTeacher || isSuperAdmin;
  const initials = (user?.firstName?.[0] || 'E').toUpperCase();
  const fullName = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || 'EdAI User';
  const avatarUri = api.resolveAssetUrl(user?.avatarUrl);

  const navigateTo = (route: string) => {
    setOpen(false);
    router.push(route as never);
  };

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        hitSlop={8}
        style={({ pressed }) => [
          styles.avatarBtn,
          { backgroundColor: theme.sageSoft, borderColor: theme.border },
          pressed && { opacity: 0.8 },
        ]}
      >
        {avatarUri ? (
          <Image source={{ uri: avatarUri }} style={styles.avatarImg} />
        ) : (
          <Text style={[styles.avatarText, { color: theme.sage }]}>{initials}</Text>
        )}
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[
              styles.menuCard,
              {
                top: Math.max(insets.top + 56, 72),
                backgroundColor: theme.card,
                borderColor: theme.border,
              },
            ]}
          >
            <View style={styles.profileHeader}>
              <View style={[styles.menuAvatar, { backgroundColor: theme.sageSoft }]}>
                <Text style={[styles.avatarText, { color: theme.sage }]}>{initials}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.name, { color: theme.text }]} numberOfLines={1}>
                  {fullName}
                </Text>
                <Text style={[styles.email, { color: theme.textMuted }]} numberOfLines={1}>
                  {user?.email}
                </Text>
              </View>
              <StatusBadge label={user?.role || 'member'} tone="sage" />
            </View>

            <View style={[styles.divider, { backgroundColor: theme.border }]} />

            <Pressable
              onPress={() => navigateTo('/(protected)/profile')}
              style={({ pressed }) => [styles.menuItem, pressed && { backgroundColor: theme.bgElevated }]}
            >
              <Ionicons name="person-circle-outline" size={18} color={theme.text} />
              <Text style={[styles.menuLabel, { color: theme.text }]}>Profile &amp; Photo</Text>
              <Ionicons name="chevron-forward" size={16} color={theme.textSubtle} />
            </Pressable>

            <Pressable
              onPress={() => navigateTo('/(protected)/settings')}
              style={({ pressed }) => [styles.menuItem, pressed && { backgroundColor: theme.bgElevated }]}
            >
              <Ionicons name="settings-outline" size={18} color={theme.text} />
              <Text style={[styles.menuLabel, { color: theme.text }]}>Settings &amp; Appearance</Text>
              <Ionicons name="chevron-forward" size={16} color={theme.textSubtle} />
            </Pressable>

            {isStaff ? (
              <Pressable
                onPress={() => navigateTo('/(protected)/people')}
                style={({ pressed }) => [styles.menuItem, pressed && { backgroundColor: theme.bgElevated }]}
              >
                <Ionicons name="people-outline" size={18} color={theme.text} />
                <Text style={[styles.menuLabel, { color: theme.text }]}>
                  {isAdmin || isSuperAdmin ? 'People & Onboarding' : 'Students'}
                </Text>
                <Ionicons name="chevron-forward" size={16} color={theme.textSubtle} />
              </Pressable>
            ) : null}

            {isAdmin || isSuperAdmin ? (
              <Pressable
                onPress={() => navigateTo('/(protected)/organization')}
                style={({ pressed }) => [styles.menuItem, pressed && { backgroundColor: theme.bgElevated }]}
              >
                <Ionicons name="git-network-outline" size={18} color={theme.text} />
                <Text style={[styles.menuLabel, { color: theme.text }]}>Organization &amp; Heads</Text>
                <Ionicons name="chevron-forward" size={16} color={theme.textSubtle} />
              </Pressable>
            ) : null}

            {hasPermission('view_audit_logs') ? (
              <Pressable
                onPress={() => navigateTo('/(protected)/audit-logs')}
                style={({ pressed }) => [styles.menuItem, pressed && { backgroundColor: theme.bgElevated }]}
              >
                <Ionicons name="time-outline" size={18} color={theme.text} />
                <Text style={[styles.menuLabel, { color: theme.text }]}>Audit History</Text>
                <Ionicons name="chevron-forward" size={16} color={theme.textSubtle} />
              </Pressable>
            ) : null}

            <View style={[styles.divider, { backgroundColor: theme.border }]} />

            <Pressable
              onPress={() => {
                setOpen(false);
                logout();
              }}
              style={({ pressed }) => [styles.menuItem, pressed && { backgroundColor: theme.dangerSoft }]}
            >
              <Ionicons name="log-out-outline" size={18} color={theme.danger} />
              <Text style={[styles.menuLabel, { color: theme.danger }]}>Sign Out</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  avatarBtn: {
    width: 40,
    height: 40,
    borderRadius: RADII.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: {
    width: '100%',
    height: '100%',
  },
  avatarText: {
    fontSize: 15,
    fontWeight: '700',
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.25)',
  },
  menuCard: {
    position: 'absolute',
    right: SPACING.xl,
    width: 280,
    borderRadius: RADII.xl,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.16,
    shadowRadius: 24,
    elevation: 10,
  },
  profileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    padding: SPACING.lg,
  },
  menuAvatar: {
    width: 36,
    height: 36,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: {
    fontSize: 14,
    fontWeight: '700',
  },
  email: {
    fontSize: 11,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md + 2,
  },
  menuLabel: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
  },
});
