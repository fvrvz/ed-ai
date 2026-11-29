import React, { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '../contexts/AuthContext';
import { AppButton, AppInput, EditorialCard, ScreenContainer, StatusBadge } from '../components/ui/Primitives';
import { RADII, SPACING, TYPOGRAPHY, useTheme } from '../theme/tokens';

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
    <ScreenContainer keyboardAware content-center>
      <View style={styles.hero}>
        <Image
          source={require('../../assets/expo.icon/Assets/default.png')}
          style={styles.logo}
          resizeMode="contain"
        />
        <StatusBadge label="Cloudflare D1 • Vectorize RAG" tone="sage" />
        <Text style={[styles.title, { color: theme.text, fontFamily: TYPOGRAPHY.serif }]}>
          Welcome back to EdAI
        </Text>
        <Text style={[styles.subtitle, { color: theme.textMuted }]}>
          Course-locked AI study assistant, attendance, leaves &amp; campus operations.
        </Text>
      </View>

      <EditorialCard style={styles.card}>
        <AppInput
          label="Institutional Email"
          placeholder="student@university.edu"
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
        <AppButton label="Sign In to Campus" onPress={handleLogin} loading={loading} />
        <AppButton
          label="New student or faculty? Create account"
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
    marginTop: SPACING.lg,
    marginBottom: SPACING.md,
  },
  logo: {
    width: 72,
    height: 72,
    borderRadius: RADII.lg,
    marginBottom: SPACING.xs,
  },
  title: {
    fontSize: 32,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    textAlign: 'center',
    maxWidth: 320,
    lineHeight: 20,
  },
  card: {
    gap: SPACING.md,
  },
});
