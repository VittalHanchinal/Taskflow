import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authApi } from '../api/services';
import { accessApi } from '../api/accessApi';
import {
  hasActiveTabSession,
  markSessionActive,
  refreshSession,
  registerAuthFailureHandler,
  setAccessToken,
} from '../api/axiosInstance';

const AuthContext = createContext(null);

export function isLeadershipJobTitle(jobTitle) {
  const t = (jobTitle || '').trim().toLowerCase();
  if (!t) return false;
  return (
    t.includes('manager') ||
    t.includes('product owner') ||
    t.includes('scrum master') ||
    t.includes('lead') ||
    t.includes('business analyst')
  );
}

export function getHomePathForRole(role, jobTitle) {
  switch (role) {
    case 'ADMIN':
      return '/admin/dashboard';
    case 'PROJECT_MANAGER':
      return '/manager/dashboard';
    case 'EMPLOYEE':
    default:
      return isLeadershipJobTitle(jobTitle) ? '/manager/dashboard' : '/employee/dashboard';
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [access, setAccess] = useState(null);
  const [initializing, setInitializing] = useState(true);

  const clearSession = useCallback(() => {
    setAccessToken(null);
    markSessionActive(false);
    setUser(null);
    setAccess(null);
  }, []);

  const loadAccess = useCallback(async () => {
    try {
      const data = await accessApi.myAccess();
      setAccess(data);
      return data;
    } catch {
      setAccess(null);
      return null;
    }
  }, []);

  useEffect(() => {
    registerAuthFailureHandler(clearSession);

    // Never auto-login a fresh tab, reopened browser, or new Incognito window.
    // Only restore session if this tab explicitly logged in before (survives F5).
    if (!hasActiveTabSession()) {
      setInitializing(false);
      return;
    }

    refreshSession()
      .then(async (data) => {
        if (data?.accessToken && data?.user) {
          setAccessToken(data.accessToken);
          setUser(data.user);
          await loadAccess();
        } else {
          clearSession();
        }
      })
      .catch(() => {
        clearSession();
      })
      .finally(() => {
        setInitializing(false);
      });
  }, [clearSession, loadAccess]);

  const login = useCallback(async (email, password) => {
    const data = await authApi.login({ email, password });
    setAccessToken(data.accessToken);
    markSessionActive(true);
    setUser(data.user);
    const accessData = await loadAccess();
    return {
      ...data.user,
      homeRoute: accessData?.homeRoute || getHomePathForRole(data.user.role, data.user.jobTitle),
    };
  }, [loadAccess]);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const refreshUser = useCallback(async () => {
    const profile = await authApi.me();
    setUser(profile);
    await loadAccess();
    return profile;
  }, [loadAccess]);

  const hasPermission = useCallback(
    (code) => Boolean(access?.permissions?.includes(code)),
    [access]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        access,
        menus: access?.menus || [],
        homeRoute: access?.homeRoute || getHomePathForRole(user?.role, user?.jobTitle),
        initializing,
        isAuthenticated: Boolean(user),
        hasPermission,
        refreshAccess: loadAccess,
        login,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}