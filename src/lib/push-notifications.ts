import { Platform } from 'react-native';
import * as Device from 'expo-device';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import type { QueryClient } from '@tanstack/react-query';
import { api } from '@lib/api-client';

export async function registerForPushNotificationsAsync(): Promise<void> {
  if (!Device.isDevice || Platform.OS === 'web') return;
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return;

  try {
    const Notifications = await import('expo-notifications');
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('edai_alerts', {
        name: 'EdAI Live Alerts',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 200, 150, 200],
        lightColor: '#3B6E5C',
        sound: 'default',
      });
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') return;

    const projectId = Constants.expoConfig?.extra?.eas?.projectId;
    const tokenRes = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    if (tokenRes?.data) {
      await api.registerPushToken(tokenRes.data, Platform.OS);
    }
  } catch {
    // Ignore push registration errors when permissions or native modules are unavailable.
  }
}

export function setupNotificationListeners({
  queryClient,
  showToast,
  onNavigate,
}: {
  queryClient: QueryClient;
  showToast: (opts: { type: 'info' | 'success' | 'error'; title: string; message?: string }) => void;
  onNavigate: (path: string) => void;
}): () => void {
  if (Platform.OS === 'web' || Constants.executionEnvironment === ExecutionEnvironment.StoreClient) {
    return () => {};
  }

  let active = true;
  let cleanupFns: Array<() => void> = [];

  (async () => {
    try {
      const Notifications = await import('expo-notifications');
      if (!active) return;

      const invalidateForData = (data: Record<string, unknown> | undefined) => {
        queryClient.invalidateQueries({ queryKey: ['overview'] });
        const courseId = typeof data?.courseId === 'string' ? data.courseId : null;
        if (courseId) {
          queryClient.invalidateQueries({ queryKey: ['course-docs', courseId] });
          queryClient.invalidateQueries({ queryKey: ['course-issues', courseId] });
          queryClient.invalidateQueries({ queryKey: ['course-quizzes', courseId] });
          queryClient.invalidateQueries({ queryKey: ['courses'] });
        }
        if (data?.type === 'leave' || data?.type === 'attendance') {
          queryClient.invalidateQueries({ queryKey: ['campus'] });
        }
      };

      const receivedSub = Notifications.addNotificationReceivedListener((notification) => {
        const content = notification.request.content;
        const data = (content.data || {}) as Record<string, unknown>;
        invalidateForData(data);
        if (content.title) {
          showToast({
            type: 'info',
            title: content.title,
            message: content.body || undefined,
          });
        }
      });

      const responseSub = Notifications.addNotificationResponseReceivedListener((response) => {
        const data = (response.notification.request.content.data || {}) as Record<string, unknown>;
        invalidateForData(data);
        const courseId = typeof data.courseId === 'string' ? data.courseId : null;
        if (courseId) {
          onNavigate(`/course/${courseId}`);
        } else if (data.type === 'leave' || data.type === 'attendance') {
          onNavigate('/(protected)');
        }
      });

      cleanupFns = [() => receivedSub.remove(), () => responseSub.remove()];
    } catch {
      // Ignore on unsupported environments
    }
  })();

  return () => {
    active = false;
    cleanupFns.forEach((fn) => fn());
  };
}
