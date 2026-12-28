import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authApi } from '../api/services';
import { accessApi } from '../api/accessApi';
import { registerAuthFailureHandler, setAccessToken } from '../api/axiosInstance';

const AuthContext = createContext(null);

export function getHomePathForRole(role) {
  switch (role) {
    case 'ADMIN':
      return '/admin/dashboard';
    case 'PROJECT_MANAGER':
      return '/manager/dashboard';
    case 'EMPLOYEE':
    default:
      return '/employee/dashboard';
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [access, setAccess] = useState(null);
  const [initializing, setInitializing] = useState(true);

  const clearSession = useCallback(() => {
    setAccessToken(null);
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
    authApi
      .refresh()
      .then(async (data) => {
        if (data?.accessToken && data?.user) {
          setAccessToken(data.accessToken);
          setUser(data.user);
          await loadAccess();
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
    setUser(data.user);
    await loadAccess();
    return data.user;
  }, [loadAccess]);

  const register = useCallback(async (payload) => {
    const data = await authApi.register(payload);
    setAccessToken(data.accessToken);
    setUser(data.user);
    await loadAccess();
    return data.user;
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

  const hasFeature = useCallback(
    (code) => (access?.features ? Boolean(access.features[code]) : true),
    [access]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        access,
        menus: access?.menus || [],
        homeRoute: access?.homeRoute || getHomePathForRole(user?.role),
        initializing,
        isAuthenticated: Boolean(user),
        hasPermission,
        hasFeature,
        refreshAccess: loadAccess,
        login,
        register,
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