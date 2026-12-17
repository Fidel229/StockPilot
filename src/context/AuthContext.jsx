import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, get, post } from '../lib/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [company, setCompany] = useState(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const data = await get('/auth/me');
      setUser(data.user);
      setCompany(data.company);
      return data;
    } catch {
      setUser(null);
      setCompany(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const onUnauthorized = () => {
      setUser(null);
      setCompany(null);
    };
    window.addEventListener('sp:unauthorized', onUnauthorized);
    return () => window.removeEventListener('sp:unauthorized', onUnauthorized);
  }, [refresh]);

  const login = useCallback(async (email, password) => {
    const data = await post('/auth/login', { email, password });
    setUser(data.user);
    setCompany(data.company);
    return data;
  }, []);

  const register = useCallback(async (payload) => {
    const data = await post('/auth/register', payload);
    setUser(data.user);
    setCompany(data.company);
    return data;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api('/auth/logout', { method: 'POST' });
    } catch {
      /* ignore network errors on logout */
    }
    setUser(null);
    setCompany(null);
  }, []);

  const value = useMemo(
    () => ({
      user,
      company,
      loading,
      isAdmin: user?.role === 'admin',
      login,
      register,
      logout,
      refresh,
      setUser,
      setCompany,
    }),
    [user, company, loading, login, register, logout, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth doit être utilisé dans AuthProvider');
  return ctx;
}
