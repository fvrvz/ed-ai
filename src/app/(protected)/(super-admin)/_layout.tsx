import React from 'react';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@theme/tokens';
import { useIsDesktopWeb } from '@components/layout/ResponsiveWebShell';

export default function SuperAdminTabsLayout() {
  const theme = useTheme();
  const isDesktopWeb = useIsDesktopWeb();

  return (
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
  );
}
