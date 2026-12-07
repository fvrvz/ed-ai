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

const MEMBER_NAV: WebNavItem[] = [
  { label: 'Overview', href: '/(protected)/(member)', matchPath: '/', icon: 'grid-outline' },
  { label: 'Courses', href: '/(protected)/(member)/courses', matchPath: '/courses', icon: 'book-outline' },
  { label: 'Campus', href: '/(protected)/(member)/campus', matchPath: '/campus', icon: 'calendar-outline' },
];

const MEMBER_SECONDARY: WebNavItem[] = [
  { label: 'Settings', href: '/(protected)/settings', matchPath: '/settings', icon: 'settings-outline' },
  { label: 'Profile', href: '/(protected)/profile', matchPath: '/profile', icon: 'person-circle-outline' },
];

export default function MemberTabsLayout() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const isDesktopWeb = useIsDesktopWeb();
  const bottomPad = Platform.OS === 'ios' ? Math.max(insets.bottom - 2, 10) : 10;

  return (
    <ResponsiveWebShell navItems={MEMBER_NAV} secondaryItems={MEMBER_SECONDARY}>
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
          tabBarIcon: ({ color, size }) => <Ionicons name="book-outline" size={size} color={String(color)} />,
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
