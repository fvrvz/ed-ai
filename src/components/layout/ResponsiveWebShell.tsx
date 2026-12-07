import React from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Href, usePathname, useRouter } from 'expo-router';
import { useAuth } from '@contexts/AuthContext';
import { useTheme } from '@theme/tokens';

export interface WebNavItem {
  label: string;
  href: Href;
  matchPath: string;
  icon: keyof typeof Ionicons.glyphMap;
}

export function useIsDesktopWeb(): boolean {
  const { width } = useWindowDimensions();
  return Platform.OS === 'web' && width >= 900;
}

export function useViewportTier() {
  const { width } = useWindowDimensions();
  const isWeb = Platform.OS === 'web';
  return {
    width,
    isDesktop: isWeb && width >= 900,
    isWide: isWeb && width >= 1200,
  };
}

const SUPER_ADMIN_NAV: WebNavItem[] = [
  { label: 'Institutions', href: '/(protected)/(super-admin)', matchPath: '/', icon: 'business-outline' },
  { label: 'People', href: '/(protected)/people', matchPath: '/people', icon: 'people-outline' },
  { label: 'Audit Logs', href: '/(protected)/audit-logs', matchPath: '/audit-logs', icon: 'document-text-outline' },
];

const SUPER_ADMIN_SECONDARY: WebNavItem[] = [
  { label: 'Settings', href: '/(protected)/settings', matchPath: '/settings', icon: 'settings-outline' },
  { label: 'Profile', href: '/(protected)/profile', matchPath: '/profile', icon: 'person-circle-outline' },
];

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

const MEMBER_NAV: WebNavItem[] = [
  { label: 'Overview', href: '/(protected)/(member)', matchPath: '/', icon: 'grid-outline' },
  { label: 'Courses', href: '/(protected)/(member)/courses', matchPath: '/courses', icon: 'book-outline' },
  { label: 'Campus', href: '/(protected)/(member)/campus', matchPath: '/campus', icon: 'calendar-outline' },
];

const MEMBER_SECONDARY: WebNavItem[] = [
  { label: 'Settings', href: '/(protected)/settings', matchPath: '/settings', icon: 'settings-outline' },
  { label: 'Profile', href: '/(protected)/profile', matchPath: '/profile', icon: 'person-circle-outline' },
];

export const RoleResponsiveWebShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isSuperAdmin, isAdmin, isTeacher, isSubscriptionLocked } = useAuth();
  if (!user || user.mustResetPassword || isSubscriptionLocked) {
    return <>{children}</>;
  }
  const navItems = isSuperAdmin
    ? SUPER_ADMIN_NAV
    : isAdmin || isTeacher
      ? ADMIN_NAV
      : MEMBER_NAV;
  const secondaryItems = isSuperAdmin
    ? SUPER_ADMIN_SECONDARY
    : isAdmin || isTeacher
      ? ADMIN_SECONDARY
      : MEMBER_SECONDARY;
  return (
    <ResponsiveWebShell navItems={navItems} secondaryItems={secondaryItems}>
      {children}
    </ResponsiveWebShell>
  );
};

export const ResponsiveWebShell: React.FC<{
  navItems: WebNavItem[];
  secondaryItems?: WebNavItem[];
  children: React.ReactNode;
}> = ({ navItems, secondaryItems = [], children }) => {
  const isDesktopWeb = useIsDesktopWeb();
  const theme = useTheme();
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();

  if (!isDesktopWeb) {
    return <>{children}</>;
  }

  const isActive = (matchPath: string): boolean => {
    if (matchPath === '/') return pathname === '/' || pathname === '';
    return pathname === matchPath || pathname.startsWith(`${matchPath}/`);
  };

  const renderNavButton = (item: WebNavItem) => {
    const active = isActive(item.matchPath);
    return (
      <Pressable
        key={item.matchPath}
        onPress={() => router.push(item.href)}
        style={[
          styles.navItem,
          active && { backgroundColor: theme.sageSoft },
        ]}
      >
        <Ionicons
          name={item.icon}
          size={18}
          color={active ? theme.sage : theme.textMuted}
        />
        <Text
          style={[
            styles.navLabel,
            { color: active ? theme.sage : theme.text },
          ]}
        >
          {item.label}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={[styles.root, { backgroundColor: theme.bg }]}>
      <View
        style={[
          styles.sidebar,
          { backgroundColor: theme.card, borderRightColor: theme.border },
        ]}
      >
        <View style={styles.brandRow}>
          <View style={[styles.brandBadge, { backgroundColor: theme.sage }]}>
            <Ionicons name="school-outline" size={18} color={theme.onAccent} />
          </View>
          <View>
            <Text style={[styles.brandTitle, { color: theme.text }]}>EdAI</Text>
            <Text style={[styles.brandRole, { color: theme.textSubtle }]}>
              {(user?.role ?? 'member').replace('_', ' ')}
            </Text>
          </View>
        </View>

        <ScrollView style={styles.navList} showsVerticalScrollIndicator={false}>
          <Text style={[styles.sectionLabel, { color: theme.textSubtle }]}>
            WORKSPACE
          </Text>
          {navItems.map(renderNavButton)}

          {secondaryItems.length > 0 && (
            <>
              <Text
                style={[
                  styles.sectionLabel,
                  { color: theme.textSubtle, marginTop: 18 },
                ]}
              >
                MANAGE
              </Text>
              {secondaryItems.map(renderNavButton)}
            </>
          )}
        </ScrollView>

        <View style={[styles.footer, { borderTopColor: theme.border }]}>
          <View style={styles.userInfo}>
            <Text
              numberOfLines={1}
              style={[styles.userName, { color: theme.text }]}
            >
              {user ? `${user.firstName} ${user.lastName}` : 'Account'}
            </Text>
            <Text
              numberOfLines={1}
              style={[styles.userEmail, { color: theme.textSubtle }]}
            >
              {user?.email ?? ''}
            </Text>
          </View>
          <Pressable
            onPress={() => void logout()}
            style={[styles.logoutBtn, { borderColor: theme.border }]}
          >
            <Ionicons name="log-out-outline" size={16} color={theme.danger} />
            <Text style={[styles.logoutText, { color: theme.danger }]}>
              Sign out
            </Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.mainArea}>
        <View style={styles.mainContainer}>{children}</View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    flexDirection: 'row',
    minHeight: '100%' as unknown as number,
  },
  sidebar: {
    width: 244,
    borderRightWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 18,
    justifyContent: 'space-between',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 8,
    marginBottom: 20,
  },
  brandBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTitle: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  brandRole: {
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'capitalize',
  },
  navList: {
    flex: 1,
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
    paddingHorizontal: 10,
    marginBottom: 6,
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 10,
    marginBottom: 2,
  },
  navLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  footer: {
    borderTopWidth: 1,
    paddingTop: 12,
    gap: 10,
  },
  userInfo: {
    paddingHorizontal: 6,
  },
  userName: {
    fontSize: 13,
    fontWeight: '700',
  },
  userEmail: {
    fontSize: 11,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 8,
  },
  logoutText: {
    fontSize: 12,
    fontWeight: '600',
  },
  mainArea: {
    flex: 1,
    alignItems: 'center',
  },
  mainContainer: {
    flex: 1,
    width: '100%',
    maxWidth: 1260,
  },
});
