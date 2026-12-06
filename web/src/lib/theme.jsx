import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const ThemeContext = createContext(null);
const STORAGE_KEY = 'color-scheme';

const getSystemScheme = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';

const readStored = () => {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
};

const syncDom = (mode, systemScheme) => {
  const effective = mode === 'system' ? systemScheme : mode;
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) meta.content = mode === 'system' ? 'light dark' : mode;
  document.documentElement.classList.toggle('dark', effective === 'dark');
  return effective;
};

export const ThemeProvider = ({ children }) => {
  const [mode, setModeState] = useState(readStored);
  const [systemScheme, setSystemScheme] = useState(getSystemScheme);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onSystemChange = (e) => setSystemScheme(e.matches ? 'dark' : 'light');
    mq.addEventListener('change', onSystemChange);

    const onStorage = (e) => {
      if (e.key === STORAGE_KEY) setModeState(readStored());
    };
    window.addEventListener('storage', onStorage);

    return () => {
      mq.removeEventListener('change', onSystemChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const resolved = useMemo(() => syncDom(mode, systemScheme), [mode, systemScheme]);

  const setMode = useCallback((next) => {
    try {
      if (next === 'system') localStorage.removeItem(STORAGE_KEY);
      else localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* ignore storage blocked */
    }
    setModeState(next);
  }, []);

  // Two-state quick toggle per Modern Web Guidance: switches opposite to the
  // currently rendered scheme and clears storage when returning to OS default.
  const toggle = useCallback(() => {
    const target = resolved === 'dark' ? 'light' : 'dark';
    setMode(target === systemScheme ? 'system' : target);
  }, [resolved, systemScheme, setMode]);

  const value = useMemo(
    () => ({ mode, resolved, systemScheme, setMode, toggle }),
    [mode, resolved, systemScheme, setMode, toggle]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export const useTheme = () => {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
};
