import React, { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '@contexts/AuthContext';
import { AppButton, AppInput, EditorialCard, ScreenContainer, StatusBadge } from '@ui/Primitives';
import { ScreenHeader } from '@ui/ScreenHeader';
import { RADII, SPACING, useTheme } from '@theme/tokens';

export default function RegisterScreen() {
  const { register } = useAuth();
  const router = useRouter();
  const theme = useTheme();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [institutionCode, setInstitutionCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleRegister = async () => {
    setError(null);
    if (!firstName.trim() || !email.trim() || password.length < 8) {
      setError('First name, valid email, and password (min 8 chars) are required.');
      return;
    }
    if (!institutionCode.trim()) {
      setError('Institution code is required for faculty onboarding.');
      return;
    }
    setLoading(true);
    try {
      await register({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        password,
        institutionCode: institutionCode.trim(),
        role: 'teacher',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Onboarding failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScreenContainer keyboardAware>
      <ScreenHeader title="Faculty Onboarding" subtitle="Join with your institution code" />
      <View style={styles.header}>
        <Image
          source={require('../../assets/expo.icon/Assets/default.png')}
          style={styles.logo}
          resizeMode="contain"
        />
        <StatusBadge label="Faculty Onboarding" tone="sage" style={{ alignSelf: 'center' }} />
        <Text style={[styles.title, { color: theme.text }]}>Join your institution</Text>
        <Text style={[styles.subtitle, { color: theme.textMuted }]}>
          Students receive login credentials directly from their teacher or institution.
        </Text>
      </View>

      <EditorialCard style={styles.card}>
        <View style={styles.row}>
          <View style={styles.half}>
            <AppInput label="First Name" placeholder="Aarav" value={firstName} onChangeText={setFirstName} />
          </View>
          <View style={styles.half}>
            <AppInput label="Last Name" placeholder="Sharma" value={lastName} onChangeText={setLastName} />
          </View>
        </View>

        <AppInput
          label="Work Email"
          placeholder="faculty@institution.edu"
          autoCapitalize="none"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
        />

        <AppInput
          label="Institution Code"
          placeholder="e.g. DPS2026"
          autoCapitalize="characters"
          value={institutionCode}
          onChangeText={setInstitutionCode}
        />

        <AppInput
          label="Password"
          placeholder="Minimum 8 characters"
          secureTextEntry
          value={password}
          onChangeText={setPassword}
          error={error}
        />

        <AppButton label="Create Teacher Account" onPress={handleRegister} loading={loading} />
        <AppButton label="Back to Sign In" variant="ghost" onPress={() => router.back()} />
      </EditorialCard>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    alignItems: 'center',
    gap: SPACING.xs,
    marginTop: SPACING.md,
    marginBottom: SPACING.md,
  },
  logo: {
    width: 60,
    height: 60,
    borderRadius: RADII.lg,
    marginBottom: 4,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
    paddingHorizontal: SPACING.md,
  },
  card: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    gap: SPACING.sm,
  },
  row: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  half: {
    flex: 1,
  },
});
