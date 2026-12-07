import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  api,
  AuthUser,
  getStoredToken,
  InstitutionSubscription,
  setStoredToken,
  setUnauthorizedHandler,
  UserRole,
} from '@lib/api-client';
import { clearAllOfflineBundles } from '@lib/offline-cache';
import { clearPersistedQueryCache } from '@lib/query-persistence';
import { registerForPushNotificationsAsync } from '@lib/push-notifications';

interface AuthContextValue {
  user: AuthUser | null;
  institutionSubscription: InstitutionSubscription | null;
  isSubscriptionLocked: boolean;
  isLoading: boolean;
  isLoggedIn: boolean;
  isSuperAdmin: boolean;
  isAdmin: boolean;
  isTeacher: boolean;
  isStudent: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
    institutionCode?: string;
    role?: UserRole;
  }) => Promise<void>;
  changePassword: (payload: { currentPassword?: string; newPassword: string }) => Promise<void>;
  refreshUser: () => Promise<void>;
  hasPermission: (perm: string) => boolean;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [institutionSubscription, setInstitutionSubscription] = useState<InstitutionSubscription | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const logout = useCallback(async () => {
    await setStoredToken(null);
    await Promise.all([clearPersistedQueryCache(), clearAllOfflineBundles()]);
    setUser(null);
    setInstitutionSubscription(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      void logout();
    });
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  useEffect(() => {
    (async () => {
      try {
        const token = await getStoredToken();
        if (token) {
          const { user: me, institutionSubscription: sub } = await api.me();
          setUser(me);
          setInstitutionSubscription(sub ?? null);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message.toLowerCase() : '';
        if (msg.includes('unauthorized') || msg.includes('401') || msg.includes('invalid')) {
          await setStoredToken(null);
          setUser(null);
          setInstitutionSubscription(null);
        }
      } finally {
        setIsLoading(false);
      }
    })();
  }, []);

  useEffect(() => {
    if (user?.id) {
      registerForPushNotificationsAsync().catch(() => {});
    }
  }, [user?.id]);

  const login = async (email: string, password: string) => {
    const res = await api.login(email, password);
    await setStoredToken(res.token);
    setUser(res.user);
    setInstitutionSubscription(res.institutionSubscription ?? null);
  };

  const register = async (payload: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
    institutionCode?: string;
    role?: UserRole;
  }) => {
    const res = await api.register(payload);
    await setStoredToken(res.token);
    setUser(res.user);
    setInstitutionSubscription(res.institutionSubscription ?? null);
  };

  const changePassword = async (payload: { currentPassword?: string; newPassword: string }) => {
    const res = await api.changePassword(payload);
    await setStoredToken(res.token);
    setUser(res.user);
  };

  const refreshUser = async () => {
    const { user: me, institutionSubscription: sub } = await api.me();
    setUser(me);
    setInstitutionSubscription(sub ?? null);
  };

  const hasPermission = (perm: string) => {
    if (user?.role === 'admin' || user?.role === 'super_admin') return true;
    return Boolean(user?.delegatedPermissions?.includes(perm));
  };

  const role = user?.role;
  const isSubscriptionLocked = Boolean(
    user && user.role !== 'super_admin' && institutionSubscription && !institutionSubscription.isActive,
  );
  return (
    <AuthContext.Provider
      value={{
        user,
        institutionSubscription,
        isSubscriptionLocked,
        isLoading,
        isLoggedIn: Boolean(user),
        isSuperAdmin: role === 'super_admin',
        isAdmin: role === 'admin',
        isTeacher: role === 'teacher',
        isStudent: role === 'student' || role === 'parent',
        login,
        register,
        changePassword,
        refreshUser,
        hasPermission,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
