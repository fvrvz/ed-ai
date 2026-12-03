import React, { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '@contexts/AuthContext';
import { AppButton, AppInput, EditorialCard, ScreenContainer, StatusBadge } from '@ui/Primitives';
import { RADII, SPACING, useTheme } from '@theme/tokens';

export default function LoginScreen() {
  const { login } = useAuth();
  const router = useRouter();
  const theme = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    setError(null);
    if (!email.trim() || !password) {
      setError('Please enter your institutional email and password.');
      return;
    }
    setLoading(true);
    try {
      await login(email.trim(), password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScreenContainer keyboardAware>
      <View style={styles.hero}>
        <Image
          source={require('../../assets/expo.icon/Assets/default.png')}
          style={styles.logo}
          resizeMode="contain"
        />
        <StatusBadge label="Smart Campus" tone="sage" style={{ alignSelf: 'center' }} />
        <Text style={[styles.title, { color: theme.text }]}>Welcome back to EdAI</Text>
        <Text style={[styles.subtitle, { color: theme.textMuted }]}>
          Access your courses, AI study assistant, attendance, and campus updates.
        </Text>
      </View>

      <EditorialCard style={styles.card}>
        <AppInput
          label="Email"
          placeholder="you@institution.edu"
          autoCapitalize="none"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
        />
        <AppInput
          label="Password"
          placeholder="••••••••"
          secureTextEntry
          value={password}
          onChangeText={setPassword}
          error={error}
        />
        <AppButton label="Sign In" onPress={handleLogin} loading={loading} />
        <AppButton
          label="Forgot password?"
          variant="ghost"
          onPress={() => router.push('/(public)/forgot-password' as never)}
        />
        <AppButton
          label="Teacher with an institution code? Join here"
          variant="ghost"
          onPress={() => router.push('/(public)/register')}
        />
      </EditorialCard>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  hero: {
    alignItems: 'center',
    gap: SPACING.sm,
    marginTop: SPACING.xxl,
    marginBottom: SPACING.sm,
  },
  logo: {
    width: 68,
    height: 68,
    borderRadius: RADII.xl,
    marginBottom: SPACING.xs,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: -0.6,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    maxWidth: 320,
  },
  card: {
    gap: SPACING.md,
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
  },
});
