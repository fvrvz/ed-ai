import React from 'react';
import { Platform } from 'react-native';
import { Stack } from 'expo-router';
import { useAuth } from '@contexts/AuthContext';
import { useTheme } from '@theme/tokens';

export default function ProtectedLayout() {
  const { user, isAdmin, isTeacher, isSuperAdmin, isStudent, isSubscriptionLocked } = useAuth();
  const theme = useTheme();
  const mustReset = Boolean(user?.mustResetPassword);
  const subLocked = !mustReset && isSubscriptionLocked;

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: theme.bg },
        animation: Platform.OS === 'ios' ? 'default' : 'fade_from_bottom',
        animationDuration: 220,
      }}
    >
      <Stack.Protected guard={mustReset}>
        <Stack.Screen name="reset-password" />
      </Stack.Protected>
      <Stack.Protected guard={subLocked}>
        <Stack.Screen name="subscription-locked" />
      </Stack.Protected>
      <Stack.Protected guard={!mustReset && !subLocked && isSuperAdmin}>
        <Stack.Screen name="(super-admin)" />
      </Stack.Protected>
      <Stack.Protected guard={!mustReset && !subLocked && (isAdmin || isTeacher)}>
        <Stack.Screen name="(admin)" />
      </Stack.Protected>
      <Stack.Protected guard={!mustReset && !subLocked && isStudent}>
        <Stack.Screen name="(member)" />
      </Stack.Protected>
      <Stack.Protected guard={!mustReset && !subLocked}>
        <Stack.Screen name="course/[id]" />
      </Stack.Protected>
      <Stack.Protected guard={!mustReset && !subLocked}>
        <Stack.Screen name="settings" />
      </Stack.Protected>
      <Stack.Protected guard={!mustReset && !subLocked}>
        <Stack.Screen name="profile" />
      </Stack.Protected>
      <Stack.Protected guard={!mustReset && !subLocked && (isAdmin || isTeacher || isSuperAdmin)}>
        <Stack.Screen name="people" />
      </Stack.Protected>
      <Stack.Protected guard={!mustReset && !subLocked && (isAdmin || isSuperAdmin)}>
        <Stack.Screen name="organization" />
      </Stack.Protected>
      <Stack.Protected guard={!mustReset && !subLocked && (isAdmin || isTeacher || isSuperAdmin)}>
        <Stack.Screen name="audit-logs" />
      </Stack.Protected>
    </Stack>
  );
}
