import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authApi } from '../api/services';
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
  const [initializing, setInitializing] = useState(true);

  const clearSession = useCallback(() => {
    setAccessToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    registerAuthFailureHandler(clearSession);
    // Attempt silent session bootstrap via HttpOnly refresh cookie
    authApi
      .refresh()
      .then((data) => {
        if (data?.accessToken && data?.user) {
          setAccessToken(data.accessToken);
          setUser(data.user);
        }
      })
      .catch(() => {
        clearSession();
      })
      .finally(() => {
        setInitializing(false);
      });
  }, [clearSession]);

  const login = useCallback(async (email, password) => {
    const data = await authApi.login({ email, password });
    setAccessToken(data.accessToken);
    setUser(data.user);
    return data.user;
  }, []);

  const register = useCallback(async (payload) => {
    const data = await authApi.register(payload);
    setAccessToken(data.accessToken);
    setUser(data.user);
    return data.user;
  }, []);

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
    return profile;
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        initializing,
        isAuthenticated: Boolean(user),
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
