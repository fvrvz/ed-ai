import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '../contexts/AuthContext';
import type { UserRole } from '../lib/api-client';
import { AppButton, AppInput, EditorialCard, ScreenContainer } from '../components/ui/Primitives';
import { RADII, SPACING, TYPOGRAPHY, useTheme } from '../theme/tokens';

const ROLE_OPTIONS: Array<{ value: UserRole; label: string }> = [
  { value: 'student', label: 'Student' },
  { value: 'teacher', label: 'Teacher' },
  { value: 'parent', label: 'Parent' },
];

export default function RegisterScreen() {
  const { register } = useAuth();
  const router = useRouter();
  const theme = useTheme();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [institutionCode, setInstitutionCode] = useState('');
  const [role, setRole] = useState<UserRole>('student');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleRegister = async () => {
    setError(null);
    if (!firstName.trim() || !email.trim() || password.length < 6) {
      setError('First name, valid email, and password (min 6 chars) are required.');
      return;
    }
    setLoading(true);
    try {
      await register({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        password,
        institutionCode: institutionCode.trim() || undefined,
        role,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScreenContainer keyboardAware>
      <View style={styles.header}>
        <Image
          source={require('../../assets/expo.icon/Assets/default.png')}
          style={styles.logo}
          resizeMode="contain"
        />
        <Text style={[styles.title, { color: theme.text, fontFamily: TYPOGRAPHY.serif }]}>
          Join your institution
        </Text>
      </View>

      <EditorialCard style={styles.card}>
        <View style={styles.row}>
          <View style={styles.half}>
            <AppInput label="First Name *" placeholder="Aarav" value={firstName} onChangeText={setFirstName} />
          </View>
          <View style={styles.half}>
            <AppInput label="Last Name" placeholder="Sharma" value={lastName} onChangeText={setLastName} />
          </View>
        </View>

        <AppInput
          label="Email *"
          placeholder="aarav@school.edu"
          autoCapitalize="none"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
        />

        <AppInput
          label="Institution Code (Optional for 1st Super Admin)"
          placeholder="e.g. DPS2026"
          autoCapitalize="characters"
          value={institutionCode}
          onChangeText={setInstitutionCode}
        />

        <View style={styles.roleGroup}>
          <Text style={[styles.roleLabel, { color: theme.textMuted }]}>Account Role</Text>
          <View style={styles.roleRow}>
            {ROLE_OPTIONS.map((opt) => {
              const active = role === opt.value;
              return (
                <Pressable
                  key={opt.value}
                  onPress={() => setRole(opt.value)}
                  style={[
                    styles.roleChip,
                    {
                      backgroundColor: active ? theme.sage : theme.bgElevated,
                      borderColor: active ? theme.sage : theme.borderStrong,
                    },
                  ]}
                >
                  <Text style={{ color: active ? theme.onAccent : theme.text, fontWeight: '600', fontSize: 13 }}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <AppInput
          label="Password *"
          placeholder="Min 6 characters"
          secureTextEntry
          value={password}
          onChangeText={setPassword}
          error={error}
        />

        <AppButton label="Create Account" onPress={handleRegister} loading={loading} />
        <AppButton label="Already registered? Sign In" variant="ghost" onPress={() => router.back()} />
      </EditorialCard>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    alignItems: 'center',
    gap: SPACING.xs,
    marginBottom: SPACING.sm,
  },
  logo: {
    width: 56,
    height: 56,
    borderRadius: RADII.md,
  },
  title: {
    fontSize: 28,
  },
  card: {
    gap: SPACING.md,
  },
  row: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  half: {
    flex: 1,
  },
  roleGroup: {
    gap: 6,
  },
  roleLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  roleRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  roleChip: {
    flex: 1,
    minHeight: 44,
    borderRadius: RADII.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
