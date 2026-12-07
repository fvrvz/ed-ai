import React from 'react';
import { Platform } from 'react-native';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@theme/tokens';
import {
  ResponsiveWebShell,
  useIsDesktopWeb,
  type WebNavItem,
} from '@components/layout/ResponsiveWebShell';

const ADMIN_NAV: WebNavItem[] = [
  { label: 'Overview', href: '/(protected)/(admin)', matchPath: '/', icon: 'grid-outline' },
  { label: 'Courses', href: '/(protected)/(admin)/courses', matchPath: '/courses', icon: 'library-outline' },
  { label: 'Campus', href: '/(protected)/(admin)/campus', matchPath: '/campus', icon: 'calendar-outline' },
];

const ADMIN_SECONDARY: WebNavItem[] = [
  { label: 'People', href: '/(protected)/people', matchPath: '/people', icon: 'people-outline' },
  { label: 'Organization', href: '/(protected)/organization', matchPath: '/organization', icon: 'business-outline' },
  { label: 'Audit Logs', href: '/(protected)/audit-logs', matchPath: '/audit-logs', icon: 'document-text-outline' },
  { label: 'Settings', href: '/(protected)/settings', matchPath: '/settings', icon: 'settings-outline' },
  { label: 'Profile', href: '/(protected)/profile', matchPath: '/profile', icon: 'person-circle-outline' },
];

export default function AdminTabsLayout() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const isDesktopWeb = useIsDesktopWeb();
  const bottomPad = Platform.OS === 'ios' ? Math.max(insets.bottom - 2, 10) : 10;

  return (
    <ResponsiveWebShell navItems={ADMIN_NAV} secondaryItems={ADMIN_SECONDARY}>
      <Tabs
      screenListeners={{
        tabPress: () => {
          if (Platform.OS !== 'web') {
            Haptics.selectionAsync().catch(() => {});
          }
        },
      }}
      screenOptions={{
        headerShown: false,
        animation: 'fade',
        lazy: false,
        freezeOnBlur: true,
        tabBarActiveTintColor: theme.sage,
        tabBarInactiveTintColor: theme.textSubtle,
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
        },
        tabBarStyle: isDesktopWeb
          ? { display: 'none' }
          : {
              backgroundColor: theme.tabBar,
              borderTopColor: theme.border,
              borderTopWidth: 1,
              height: 56 + bottomPad,
              paddingTop: 6,
              paddingBottom: bottomPad,
            },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Overview',
          tabBarIcon: ({ color, size }) => <Ionicons name="grid-outline" size={size} color={String(color)} />,
        }}
      />
      <Tabs.Screen
        name="courses"
        options={{
          title: 'Courses',
          tabBarIcon: ({ color, size }) => <Ionicons name="library-outline" size={size} color={String(color)} />,
        }}
      />
      <Tabs.Screen
        name="campus"
        options={{
          title: 'Campus',
          tabBarIcon: ({ color, size }) => <Ionicons name="calendar-outline" size={size} color={String(color)} />,
        }}
      />
      </Tabs>
    </ResponsiveWebShell>
  );
}
