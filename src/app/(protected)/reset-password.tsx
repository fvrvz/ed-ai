import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@contexts/AuthContext';
import { AppInput, EditorialCard, ScreenContainer } from '@ui/Primitives';
import { NativeActionButton } from '@ui/NativeControls';
import { RADII, SPACING, useTheme } from '@theme/tokens';

export default function ResetPasswordScreen() {
  const { user, changePassword, logout } = useAuth();
  const theme = useTheme();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async () => {
    setError(null);
    if (newPassword.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      await changePassword({ newPassword });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update password');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScreenContainer keyboardAware>
      <View style={styles.hero}>
        <View style={[styles.iconBadge, { backgroundColor: theme.sageSoft }]}>
          <Ionicons name="shield-checkmark-outline" size={28} color={theme.sage} />
        </View>
        <Text style={[styles.title, { color: theme.text }]}>Set your password</Text>
        <Text style={[styles.subtitle, { color: theme.textMuted }]}>
          Welcome, {user?.firstName || 'Scholar'}. For your security, please replace your temporary password before continuing.
        </Text>
      </View>

      <EditorialCard style={styles.card}>
        <AppInput
          label="New Password"
          placeholder="Minimum 8 characters"
          secureTextEntry
          value={newPassword}
          onChangeText={setNewPassword}
        />
        <AppInput
          label="Confirm Password"
          placeholder="Re-enter your new password"
          secureTextEntry
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          error={error}
        />
        <NativeActionButton
          title={busy ? 'Updating…' : 'Save & Continue'}
          loading={busy}
          onPress={handleSubmit}
        />
        <NativeActionButton title="Sign Out" variant="ghost" onPress={logout} />
      </EditorialCard>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  hero: {
    alignItems: 'center',
    gap: SPACING.sm,
    marginTop: SPACING.lg,
    marginBottom: SPACING.md,
  },
  iconBadge: {
    width: 60,
    height: 60,
    borderRadius: RADII.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    paddingHorizontal: SPACING.md,
  },
  card: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    gap: SPACING.md,
  },
});
