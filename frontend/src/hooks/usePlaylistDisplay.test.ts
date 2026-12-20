import { beforeEach, describe, expect, it } from 'vitest';
import { renderHook, act, cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';
import { usePlaylistDisplay } from './usePlaylistDisplay';

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, '', '/');
});
afterEach(cleanup);

describe('usePlaylistDisplay', () => {
  it('defaults to album', () => {
    const { result } = renderHook(() => usePlaylistDisplay());
    expect(result.current.playlistDisplay).toBe('album');
  });

  it('lets the URL win over storage', () => {
    localStorage.setItem('stalkeer_playlist_display', 'list');
    window.history.replaceState(null, '', '/?display=album');
    const { result } = renderHook(() => usePlaylistDisplay());
    expect(result.current.playlistDisplay).toBe('album');
  });

  it('falls back to the stored value when the URL has none', () => {
    localStorage.setItem('stalkeer_playlist_display', 'list');
    const { result } = renderHook(() => usePlaylistDisplay());
    expect(result.current.playlistDisplay).toBe('list');
  });

  it('ignores invalid URL and stored values', () => {
    localStorage.setItem('stalkeer_playlist_display', 'grid');
    window.history.replaceState(null, '', '/?display=wall');
    const { result } = renderHook(() => usePlaylistDisplay());
    expect(result.current.playlistDisplay).toBe('album');
  });

  it('persists a choice to the URL and storage', () => {
    const { result } = renderHook(() => usePlaylistDisplay());
    act(() => result.current.setPlaylistDisplay('list'));
    expect(result.current.playlistDisplay).toBe('list');
    expect(localStorage.getItem('stalkeer_playlist_display')).toBe('list');
    expect(window.location.search).toContain('display=list');
  });
});
