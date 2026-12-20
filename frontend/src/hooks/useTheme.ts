import { useState, useCallback, useEffect } from 'react';

export type ThemePreference = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';
// Kept for callers that only care about a concrete theme.
export type Theme = ResolvedTheme;

export const THEME_STORAGE_KEY = 'stalkeer_theme';
const DEFAULT_PREFERENCE: ThemePreference = 'dark';
const LIGHT_QUERY = '(prefers-color-scheme: light)';

function isPreference(value: string | null): value is ThemePreference {
  return value === 'light' || value === 'dark' || value === 'system';
}

function systemTheme(): ResolvedTheme {
  return typeof window.matchMedia === 'function' && window.matchMedia(LIGHT_QUERY).matches
    ? 'light'
    : 'dark';
}

export function resolveTheme(preference: ThemePreference): ResolvedTheme {
  return preference === 'system' ? systemTheme() : preference;
}

function readStoredPreference(): ThemePreference {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    return isPreference(stored) ? stored : DEFAULT_PREFERENCE;
  } catch {
    return DEFAULT_PREFERENCE;
  }
}

function applyTheme(theme: ResolvedTheme) {
  document.documentElement.dataset.theme = theme;
}

// `data-theme` is always present on <html> (set before paint by the script in
// index.html, mirrored here). Dark is the default; `system` follows the OS and
// reacts to changes while selected.
export function useTheme() {
  const [preference, setPreferenceState] = useState<ThemePreference>(readStoredPreference);
  const [osTheme, setOsTheme] = useState<ResolvedTheme>(systemTheme);
  const theme: ResolvedTheme = preference === 'system' ? osTheme : preference;

  useEffect(() => {
    if (preference !== 'system' || typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia(LIGHT_QUERY);
    const onChange = () => setOsTheme(query.matches ? 'light' : 'dark');
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, [preference]);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const setPreference = useCallback((next: ThemePreference) => {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch { /* storage unavailable: preference lasts for this session */ }
    setPreferenceState(next);
  }, []);

  return { theme, preference, setPreference };
}
