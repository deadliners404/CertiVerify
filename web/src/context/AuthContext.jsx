import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api from '../services/api.js';

const AuthContext = createContext(null);
const SESSION_HINT_KEY = 'cv_has_session';

const getSessionHint = () => {
  try {
    return typeof window !== 'undefined' && localStorage.getItem(SESSION_HINT_KEY) === '1';
  } catch {
    return false;
  }
};

const setSessionHint = (active) => {
  try {
    if (typeof window === 'undefined') return;
    if (active) localStorage.setItem(SESSION_HINT_KEY, '1');
    else localStorage.removeItem(SESSION_HINT_KEY);
  } catch {
    // ignore storage restriction
  }
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [hasSessionHint, setHasSessionHint] = useState(getSessionHint);
  const [photoVersion, setPhotoVersion] = useState(() => Date.now());

  const bumpPhoto = useCallback(() => setPhotoVersion(Date.now()), []);

  const refresh = useCallback(async () => {
    try {
      const data = await api.get('/auth/me');
      setUser(data.user);
      setProfile(data.profile ?? null);
      setSessionHint(true);
      setHasSessionHint(true);
      setPhotoVersion(Date.now());
      return data.user;
    } catch {
      setUser(null);
      setProfile(null);
      setSessionHint(false);
      setHasSessionHint(false);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const login = useCallback(async (identifier, password) => {
    const data = await api.post('/auth/login', { identifier, password });
    setUser(data.user);
    setProfile(data.profile ?? null);
    setSessionHint(true);
    setHasSessionHint(true);
    setPhotoVersion(Date.now());
    setLoading(false);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    setSessionHint(false);
    setHasSessionHint(false);
    await api.post('/auth/logout').catch(() => {});
    setUser(null);
    setProfile(null);
  }, []);

  const photoUrl = user?.hasPhoto ? `/api/auth/profile/photo?v=${photoVersion}` : null;

  const value = useMemo(
    () => ({ user, profile, photoUrl, loading, hasSessionHint, login, logout, refresh, bumpPhoto, setUser, setProfile }),
    [user, profile, photoUrl, loading, hasSessionHint, login, logout, refresh, bumpPhoto]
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
