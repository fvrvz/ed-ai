import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useToast } from '@contexts/ToastContext';
import { api } from '@lib/api-client';
import { AppButton, AppInput, EditorialCard, ScreenContainer } from '@ui/Primitives';
import { ScreenHeader } from '@ui/ScreenHeader';
import { RADII, SPACING, useTheme } from '@theme/tokens';

export default function ForgotPasswordScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { showToast } = useToast();

  const [step, setStep] = useState<'request' | 'confirm'>('request');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const handleRequestCode = async () => {
    if (!email.trim()) {
      showToast({ type: 'error', title: 'Enter your email address' });
      return;
    }
    setBusy(true);
    try {
      await api.forgotPassword(email.trim());
      setStep('confirm');
      showToast({ type: 'success', title: 'Reset code sent', message: 'Check your inbox for the 6-digit code.' });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Request failed',
        message: err instanceof Error ? err.message : 'Unable to send reset code',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async () => {
    if (!code.trim() || newPassword.length < 8) {
      showToast({ type: 'error', title: 'Invalid input', message: 'Enter the 6-digit code and an 8+ char password.' });
      return;
    }
    setBusy(true);
    try {
      await api.resetPasswordWithCode({ email: email.trim(), code: code.trim(), newPassword });
      showToast({ type: 'success', title: 'Password updated', message: 'You can now sign in.' });
      router.replace('/(public)' as never);
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Reset failed',
        message: err instanceof Error ? err.message : 'Invalid or expired code',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScreenContainer keyboardAware>
      <ScreenHeader title="Reset Password" subtitle="Verify with your institutional email" />

      <View style={styles.hero}>
        <View style={[styles.iconBadge, { backgroundColor: theme.sageSoft }]}>
          <Ionicons name="mail-open-outline" size={26} color={theme.sage} />
        </View>
        <Text style={[styles.sub, { color: theme.textMuted }]}>
          {step === 'request'
            ? 'Enter your email and we will send you a 6-digit verification code.'
            : `Enter the 6-digit code sent to ${email.trim()} and choose a new password.`}
        </Text>
      </View>

      <EditorialCard style={styles.card}>
        <AppInput
          label="Email"
          placeholder="you@institution.edu"
          autoCapitalize="none"
          keyboardType="email-address"
          editable={step === 'request'}
          value={email}
          onChangeText={setEmail}
        />

        {step === 'confirm' ? (
          <>
            <AppInput
              label="6-Digit Code"
              placeholder="123456"
              keyboardType="number-pad"
              value={code}
              onChangeText={setCode}
            />
            <AppInput
              label="New Password"
              placeholder="Minimum 8 characters"
              secureTextEntry
              value={newPassword}
              onChangeText={setNewPassword}
            />
            <AppButton label="Update Password" onPress={handleReset} loading={busy} />
          </>
        ) : (
          <AppButton label="Send Verification Code" onPress={handleRequestCode} loading={busy} />
        )}
      </EditorialCard>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  hero: {
    alignItems: 'center',
    gap: SPACING.sm,
    marginTop: SPACING.md,
  },
  iconBadge: {
    width: 56,
    height: 56,
    borderRadius: RADII.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sub: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
    maxWidth: 320,
  },
  card: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    gap: SPACING.md,
  },
});
