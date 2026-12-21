import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useTheme } from './useTheme';

type Listener = () => void;

function mockMatchMedia(initialLight: boolean) {
  const listeners = new Set<Listener>();
  const query = {
    matches: initialLight,
    addEventListener: (_: string, l: Listener) => listeners.add(l),
    removeEventListener: (_: string, l: Listener) => listeners.delete(l),
  };
  vi.stubGlobal('matchMedia', () => query);
  return {
    setLight(value: boolean) {
      query.matches = value;
      listeners.forEach(l => l());
    },
  };
}

describe('useTheme', () => {
  beforeEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset.theme;
    mockMatchMedia(false);
  });

  it('defaults to dark with data-theme set when nothing is stored', () => {
    const { result } = renderHook(() => useTheme());
    expect(result.current.preference).toBe('dark');
    expect(result.current.theme).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it.each(['light', 'dark'] as const)('keeps a stored %s preference', stored => {
    localStorage.setItem('stalkeer_theme', stored);
    const { result } = renderHook(() => useTheme());
    expect(result.current.preference).toBe(stored);
    expect(document.documentElement.dataset.theme).toBe(stored);
  });

  it('persists a new preference', () => {
    const { result } = renderHook(() => useTheme());
    act(() => result.current.setPreference('light'));
    expect(localStorage.getItem('stalkeer_theme')).toBe('light');
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('follows OS changes while the preference is system', () => {
    const media = mockMatchMedia(false);
    localStorage.setItem('stalkeer_theme', 'system');
    const { result } = renderHook(() => useTheme());
    expect(result.current.preference).toBe('system');
    expect(document.documentElement.dataset.theme).toBe('dark');
    act(() => media.setLight(true));
    expect(result.current.theme).toBe('light');
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('ignores OS changes once a fixed theme is chosen', () => {
    const media = mockMatchMedia(false);
    localStorage.setItem('stalkeer_theme', 'dark');
    renderHook(() => useTheme());
    act(() => media.setLight(true));
    expect(document.documentElement.dataset.theme).toBe('dark');
  });
});
