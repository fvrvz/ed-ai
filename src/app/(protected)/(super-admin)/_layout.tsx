import React from 'react';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@theme/tokens';
import {
  ResponsiveWebShell,
  useIsDesktopWeb,
  type WebNavItem,
} from '@components/layout/ResponsiveWebShell';

const SUPER_ADMIN_NAV: WebNavItem[] = [
  { label: 'Institutions', href: '/(protected)/(super-admin)', matchPath: '/', icon: 'business-outline' },
  { label: 'People', href: '/(protected)/people', matchPath: '/people', icon: 'people-outline' },
  { label: 'Audit Logs', href: '/(protected)/audit-logs', matchPath: '/audit-logs', icon: 'document-text-outline' },
];

const SUPER_ADMIN_SECONDARY: WebNavItem[] = [
  { label: 'Settings', href: '/(protected)/settings', matchPath: '/settings', icon: 'settings-outline' },
  { label: 'Profile', href: '/(protected)/profile', matchPath: '/profile', icon: 'person-circle-outline' },
];

export default function SuperAdminTabsLayout() {
  const theme = useTheme();
  const isDesktopWeb = useIsDesktopWeb();

  return (
    <ResponsiveWebShell navItems={SUPER_ADMIN_NAV} secondaryItems={SUPER_ADMIN_SECONDARY}>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: theme.sage,
          tabBarInactiveTintColor: theme.textSubtle,
          tabBarStyle: isDesktopWeb
            ? { display: 'none' }
            : {
                backgroundColor: theme.tabBar,
                borderTopColor: theme.border,
              },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: 'Institutions',
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="business-outline" size={size} color={String(color)} />
            ),
          }}
        />
      </Tabs>
    </ResponsiveWebShell>
  );
}
