import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api from './api.js';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [photoVersion, setPhotoVersion] = useState(() => Date.now());

  const bumpPhoto = useCallback(() => setPhotoVersion(Date.now()), []);

  const refresh = useCallback(async () => {
    try {
      const data = await api.get('/auth/me');
      setUser(data.user);
      setProfile(data.profile);
      setPhotoVersion(Date.now());
      return data.user;
    } catch {
      setUser(null);
      setProfile(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const login = async (identifier, password) => {
    const data = await api.post('/auth/login', { identifier, password });
    setUser(data.user);
    await refresh();
    return data.user;
  };

  const logout = async () => {
    await api.post('/auth/logout').catch(() => {});
    setUser(null);
    setProfile(null);
  };

  const photoUrl = user?.hasPhoto ? `/api/auth/profile/photo?v=${photoVersion}` : null;

  const value = useMemo(
    () => ({ user, profile, photoUrl, loading, login, logout, refresh, bumpPhoto, setUser, setProfile }),
    [user, profile, photoUrl, loading, login, logout, refresh, bumpPhoto]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
};

export const homeFor = (role) => {
  if (role === 'ADMIN') return '/admin';
  if (role === 'HOD') return '/staff';
  return '/student';
};
