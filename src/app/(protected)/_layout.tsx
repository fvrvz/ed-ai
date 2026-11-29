import React from 'react';
import { Stack } from 'expo-router';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../theme/tokens';

export default function ProtectedLayout() {
  const { isAdmin, isTeacher, isSuperAdmin, isStudent } = useAuth();
  const theme = useTheme();

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.bg } }}>
      <Stack.Protected guard={isSuperAdmin}>
        <Stack.Screen name="(super-admin)" />
      </Stack.Protected>
      <Stack.Protected guard={isAdmin || isTeacher}>
        <Stack.Screen name="(admin)" />
      </Stack.Protected>
      <Stack.Protected guard={isStudent}>
        <Stack.Screen name="(member)" />
      </Stack.Protected>
      <Stack.Screen name="course/[id]" />
    </Stack>
  );
}
