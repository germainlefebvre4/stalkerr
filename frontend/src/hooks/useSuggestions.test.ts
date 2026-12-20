import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useSuggestions, SUGGESTIONS_TYPE_STORAGE_KEY } from './useSuggestions';
import { api } from '../services/api';
import { SuggestionEntry, SuggestionsPage } from '../types';

vi.mock('../services/api', () => ({
  api: {
    getSuggestions: vi.fn(),
  },
}));

function entry(id: number): SuggestionEntry {
  return {
    item: {
      id,
      tvg_name: `Title ${id}`,
      group_title: 'g',
      content_type: 'movies',
      state: 'processed',
      line_content: '',
      line_hash: `h${id}`,
      line_number: 1,
      created_at: '2026-01-01T00:00:00Z',
      downloaded_at: null,
    },
    media_type: 'movie',
    tmdb_id: id,
    score: 80,
    votes: 100,
    weighted_rating: 7.5,
  };
}

function page(entries: SuggestionEntry[], total = entries.length): SuggestionsPage {
  return {
    data: entries,
    total,
    limit: 20,
    offset: 0,
    total_pages: Math.ceil(total / 20),
    coverage: { scored: entries.length, eligible: entries.length },
  };
}

describe('useSuggestions', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.mocked(api.getSuggestions).mockReset().mockResolvedValue(page([entry(1)]));
  });
  afterEach(() => {
    localStorage.clear();
  });

  it('requests both lists in parallel with the default type "all"', async () => {
    const { result } = renderHook(() => useSuggestions(true));

    await waitFor(() => expect(result.current.loading).toBe(false));

    const calls = vi.mocked(api.getSuggestions).mock.calls.map(c => c[0]);
    expect(calls).toContainEqual({ type: 'all', recent: true, limit: 12 });
    expect(calls).toContainEqual({ type: 'all', recent: false, limit: 20, offset: 0 });
    expect(result.current.type).toBe('all');
    expect(result.current.zone).toHaveLength(1);
    expect(result.current.list).toHaveLength(1);
  });

  it('uses the remembered type for the very first request', async () => {
    localStorage.setItem(SUGGESTIONS_TYPE_STORAGE_KEY, 'movie');

    const { result } = renderHook(() => useSuggestions(true));
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.type).toBe('movie');
    const types = vi.mocked(api.getSuggestions).mock.calls.map(c => c[0]?.type);
    expect(types.every(t => t === 'movie')).toBe(true);
  });

  it('ignores an unknown stored type', async () => {
    localStorage.setItem(SUGGESTIONS_TYPE_STORAGE_KEY, 'anime');

    const { result } = renderHook(() => useSuggestions(true));
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.type).toBe('all');
  });

  it('exposes the library status of the list response, or null when absent', async () => {
    vi.mocked(api.getSuggestions).mockResolvedValue({ ...page([entry(1)]), library: { radarr: 'unavailable', sonarr: 'not_configured' } });
    const { result, unmount } = renderHook(() => useSuggestions(true));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.library).toEqual({ radarr: 'unavailable', sonarr: 'not_configured' });
    unmount();

    vi.mocked(api.getSuggestions).mockResolvedValue(page([entry(1)]));
    const legacy = renderHook(() => useSuggestions(true));
    await waitFor(() => expect(legacy.result.current.loading).toBe(false));
    expect(legacy.result.current.library).toBeNull();
  });

  it('does not request anything while the tab is inactive', async () => {
    renderHook(() => useSuggestions(false));
    await act(async () => {
      await Promise.resolve();
    });
    expect(api.getSuggestions).not.toHaveBeenCalled();
  });

  it('resets to page 1, persists the type and reloads both lists when the type changes', async () => {
    const { result } = renderHook(() => useSuggestions(true));
    await waitFor(() => expect(result.current.loading).toBe(false));

    act(() => result.current.setPage(3));
    await waitFor(() => expect(result.current.page).toBe(3));
    await waitFor(() => expect(result.current.loading).toBe(false));
    vi.mocked(api.getSuggestions).mockClear();

    act(() => result.current.setType('tv'));
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.page).toBe(1);
    expect(localStorage.getItem(SUGGESTIONS_TYPE_STORAGE_KEY)).toBe('tv');
    const calls = vi.mocked(api.getSuggestions).mock.calls.map(c => c[0]);
    expect(calls).toContainEqual({ type: 'tv', recent: true, limit: 12 });
    expect(calls).toContainEqual({ type: 'tv', recent: false, limit: 20, offset: 0 });
    expect(calls).not.toContainEqual(expect.objectContaining({ offset: 40 }));
  });

  it('only reloads the list, not the zone, when the page changes', async () => {
    const { result } = renderHook(() => useSuggestions(true));
    await waitFor(() => expect(result.current.loading).toBe(false));
    vi.mocked(api.getSuggestions).mockClear();

    act(() => result.current.setPage(2));
    await waitFor(() => expect(result.current.loading).toBe(false));

    const calls = vi.mocked(api.getSuggestions).mock.calls.map(c => c[0]);
    expect(calls).toEqual([{ type: 'all', recent: false, limit: 20, offset: 20 }]);
  });

  it('exposes an error and recovers through reload()', async () => {
    vi.mocked(api.getSuggestions).mockRejectedValue(new Error('boom'));
    const { result } = renderHook(() => useSuggestions(true));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe(true);

    vi.mocked(api.getSuggestions).mockResolvedValue(page([entry(5)]));
    act(() => result.current.reload());

    await waitFor(() => expect(result.current.error).toBe(false));
    await waitFor(() => expect(result.current.list).toHaveLength(1));
    expect(result.current.loading).toBe(false);
  });

  it('exposes the coverage reported by the list response', async () => {
    vi.mocked(api.getSuggestions).mockResolvedValue({
      ...page([entry(1)]),
      coverage: { scored: 12000, eligible: 16000 },
    });
    const { result } = renderHook(() => useSuggestions(true));
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.coverage).toEqual({ scored: 12000, eligible: 16000 });
  });
});
