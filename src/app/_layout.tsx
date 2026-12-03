import React, { useEffect } from 'react';
import { AppState, Platform, View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { focusManager, QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { ListSkeleton, MetricGridSkeleton, SkeletonBox } from '@components/ui/Skeleton';
import { AuthProvider, useAuth } from '@contexts/AuthContext';
import { ThemeProvider } from '@contexts/ThemeContext';
import { ToastProvider, useToast } from '@contexts/ToastContext';
import { setupNotificationListeners } from '@lib/push-notifications';
import { hydrateQueryCache, setupQueryCachePersistence } from '@lib/query-persistence';
import { SPACING, useTheme } from '@theme/tokens';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 45_000,
      gcTime: 24 * 60 * 60 * 1000,
      retry: 1,
      refetchOnReconnect: true,
    },
  },
});

function RootNavigator() {
  const { isLoading, isLoggedIn } = useAuth();
  const theme = useTheme();

  if (isLoading) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg, padding: SPACING.xl, paddingTop: 64, gap: SPACING.xl }}>
        <View style={{ gap: SPACING.sm }}>
          <SkeletonBox width={140} height={26} />
          <SkeletonBox width={210} height={14} />
        </View>
        <MetricGridSkeleton />
        <ListSkeleton rows={3} />
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.bg } }}>
      <Stack.Protected guard={!isLoggedIn}>
        <Stack.Screen name="(public)" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={isLoggedIn}>
        <Stack.Screen name="(protected)" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
  );
}

function ThemedRoot() {
  const theme = useTheme();
  const qc = useQueryClient();
  const { showToast } = useToast();
  const router = useRouter();

  useEffect(() => {
    if (Platform.OS !== 'web') {
      SystemUI.setBackgroundColorAsync(theme.bg).catch(() => {});
    }
  }, [theme.bg]);

  useEffect(() => {
    return setupNotificationListeners({
      queryClient: qc,
      showToast,
      onNavigate: (path) => router.push(path as never),
    });
  }, [qc, router, showToast]);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <StatusBar style={theme.mode === 'dark' ? 'light' : 'dark'} />
      <RootNavigator />
    </View>
  );
}

export default function RootLayout() {
  useEffect(() => {
    void hydrateQueryCache(queryClient);
    const stopPersist = setupQueryCachePersistence(queryClient);
    const sub = AppState.addEventListener('change', (status) => {
      if (Platform.OS !== 'web') {
        focusManager.setFocused(status === 'active');
      }
    });
    return () => {
      stopPersist();
      sub.remove();
    };
  }, []);

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <ToastProvider>
            <AuthProvider>
              <ThemedRoot />
            </AuthProvider>
          </ToastProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
