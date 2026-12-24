import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useSuggestions, SUGGESTIONS_TYPE_STORAGE_KEY, SUGGESTIONS_MODE_STORAGE_KEY } from './useSuggestions';
import { api } from '../services/api';
import { SuggestionEntry, SuggestionsPage } from '../types';

vi.mock('../services/api', () => ({
  api: {
    getSuggestions: vi.fn(),
    getDismissedSuggestions: vi.fn(),
    dismissSuggestion: vi.fn(),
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

function movieEntry(id: number): SuggestionEntry {
  return entry(id);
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
    // 60 titles in the ranking, so pages 2 and 3 exist (a page beyond the total is clamped).
    vi.mocked(api.getSuggestions).mockReset().mockResolvedValue(page([entry(1)], 60));
    vi.mocked(api.getDismissedSuggestions).mockReset().mockResolvedValue({ data: [], total: 0, limit: 1, offset: 0, total_pages: 0 });
    vi.mocked(api.dismissSuggestion).mockReset().mockResolvedValue({ media_type: 'movie', tmdb_id: 1, dismissed_at: '2026-12-21T08:00:00Z' });
  });
  afterEach(() => {
    localStorage.clear();
  });

  it('requests both lists in parallel with the default type "all"', async () => {
    const { result } = renderHook(() => useSuggestions(true));

    await waitFor(() => expect(result.current.loading).toBe(false));

    const calls = vi.mocked(api.getSuggestions).mock.calls.map(c => c[0]);
    expect(calls).toContainEqual({ type: 'all', recent: true, limit: 12 });
    expect(calls).toContainEqual({ type: 'all', recent: false, limit: 20, offset: 0, mode: 'best' });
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
    expect(calls).toContainEqual({ type: 'tv', recent: false, limit: 20, offset: 0, mode: 'best' });
    expect(calls).not.toContainEqual(expect.objectContaining({ offset: 40 }));
  });

  it('only reloads the list, not the zone, when the page changes', async () => {
    const { result } = renderHook(() => useSuggestions(true));
    await waitFor(() => expect(result.current.loading).toBe(false));
    vi.mocked(api.getSuggestions).mockClear();

    act(() => result.current.setPage(2));
    await waitFor(() => expect(result.current.loading).toBe(false));

    const calls = vi.mocked(api.getSuggestions).mock.calls.map(c => c[0]);
    expect(calls).toEqual([{ type: 'all', recent: false, limit: 20, offset: 20, mode: 'best' }]);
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

/** The calls made to the list (not the zone) since the last mockClear. */
function listCalls() {
  return vi.mocked(api.getSuggestions).mock.calls.map(c => c[0]).filter(o => o?.recent === false);
}
function zoneCalls() {
  return vi.mocked(api.getSuggestions).mock.calls.map(c => c[0]).filter(o => o?.recent === true);
}

describe('useSuggestions: ordering mode and filters', () => {
  beforeEach(() => {
    localStorage.clear();
    // 100 titles in the ranking, so the pages these tests visit exist (a page beyond the total is clamped).
    vi.mocked(api.getSuggestions).mockReset().mockResolvedValue(page([movieEntry(1)], 100));
    vi.mocked(api.getDismissedSuggestions).mockReset().mockResolvedValue({ data: [], total: 0, limit: 1, offset: 0, total_pages: 0 });
  });
  afterEach(() => {
    localStorage.clear();
  });

  async function ready() {
    const hook = renderHook(() => useSuggestions(true));
    await waitFor(() => expect(hook.result.current.loading).toBe(false));
    vi.mocked(api.getSuggestions).mockClear();
    return hook;
  }

  it('defaults to the "best" mode, with no filter, and sends the mode with the list only', async () => {
    const { result } = renderHook(() => useSuggestions(true));
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.mode).toBe('best');
    expect(result.current.genres).toEqual([]);
    expect(result.current.decades).toEqual([]);
    expect(listCalls()).toEqual([{ type: 'all', recent: false, limit: 20, offset: 0, mode: 'best' }]);
    expect(zoneCalls()).toEqual([{ type: 'all', recent: true, limit: 12 }]);
  });

  it('uses the remembered mode for the very first request, and ignores an unknown one', async () => {
    localStorage.setItem(SUGGESTIONS_MODE_STORAGE_KEY, 'discoveries');
    const first = renderHook(() => useSuggestions(true));
    await waitFor(() => expect(first.result.current.loading).toBe(false));
    expect(first.result.current.mode).toBe('discoveries');
    expect(listCalls().every(o => o?.mode === 'discoveries')).toBe(true);
    first.unmount();

    localStorage.setItem(SUGGESTIONS_MODE_STORAGE_KEY, 'random');
    const second = renderHook(() => useSuggestions(true));
    await waitFor(() => expect(second.result.current.loading).toBe(false));
    expect(second.result.current.mode).toBe('best');
  });

  it('persists the mode, returns to page 1 and reloads the list but not the zone', async () => {
    const { result } = await ready();
    act(() => result.current.setPage(3));
    await waitFor(() => expect(result.current.loading).toBe(false));
    vi.mocked(api.getSuggestions).mockClear();

    act(() => result.current.setMode('discoveries'));
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.page).toBe(1);
    expect(result.current.mode).toBe('discoveries');
    expect(localStorage.getItem(SUGGESTIONS_MODE_STORAGE_KEY)).toBe('discoveries');
    expect(listCalls()).toEqual([{ type: 'all', recent: false, limit: 20, offset: 0, mode: 'discoveries' }]);
    expect(zoneCalls()).toEqual([]);
  });

  it('sends the genre, then the decade, returning to page 1 each time', async () => {
    const { result } = await ready();
    act(() => result.current.setPage(2));
    await waitFor(() => expect(result.current.loading).toBe(false));
    vi.mocked(api.getSuggestions).mockClear();

    act(() => result.current.setGenres(['Thriller']));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.page).toBe(1);
    expect(listCalls()).toEqual([{ type: 'all', recent: false, limit: 20, offset: 0, mode: 'best', genres: ['Thriller'] }]);

    act(() => result.current.setPage(2));
    await waitFor(() => expect(result.current.loading).toBe(false));
    vi.mocked(api.getSuggestions).mockClear();
    act(() => result.current.setDecades([1990]));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.page).toBe(1);
    expect(listCalls()).toEqual([{ type: 'all', recent: false, limit: 20, offset: 0, mode: 'best', genres: ['Thriller'], decades: [1990] }]);
    expect(zoneCalls()).toEqual([]);
  });

  it('keeps the zone request to the type alone while a mode and filters are set', async () => {
    const { result } = await ready();
    act(() => {
      result.current.setMode('discoveries');
      result.current.setGenres(['Drama']);
      result.current.setDecades([1980]);
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    vi.mocked(api.getSuggestions).mockClear();

    act(() => result.current.reload());
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(zoneCalls()).toEqual([{ type: 'all', recent: true, limit: 12 }]);
  });

  /** Makes every list response offer these values. */
  function offer(genres: string[], decades: number[]) {
    vi.mocked(api.getSuggestions).mockResolvedValue({
      ...page([movieEntry(1)], 100),
      facets: { genres: genres.map(name => ({ name, count: 1 })), decades: decades.map(decade => ({ decade, count: 0 })) },
    });
  }

  it('keeps the filters the new type also offers when the type changes, with one request', async () => {
    offer(['Drama', 'Western'], [1990, 1960]);
    const { result } = await ready();
    act(() => {
      result.current.setMode('discoveries');
      result.current.setGenres(['drama']);
      result.current.setDecades([1960]);
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    vi.mocked(api.getSuggestions).mockClear();

    act(() => result.current.setType('tv'));
    await waitFor(() => expect(result.current.loading).toBe(false));

    // A count of 0 still means the type has the value.
    expect(result.current.genres).toEqual(['drama']);
    expect(result.current.decades).toEqual([1960]);
    expect(result.current.mode).toBe('discoveries');
    expect(listCalls()).toEqual([
      { type: 'tv', recent: false, limit: 20, offset: 0, mode: 'discoveries', genres: ['drama'], decades: [1960] },
    ]);
  });

  it('drops the values the new type does not offer, then asks again without them', async () => {
    offer(['Drama', 'Western'], [1990, 1960]);
    const { result } = await ready();
    act(() => {
      result.current.setGenres(['Drama', 'Western']);
      result.current.setDecades([1960]);
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    offer(['Drama'], [1990]);
    vi.mocked(api.getSuggestions).mockClear();

    act(() => result.current.setType('tv'));
    await waitFor(() => expect(listCalls()).toHaveLength(2));
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.genres).toEqual(['Drama']);
    expect(result.current.decades).toEqual([]);
    expect(listCalls()[1]).toEqual({ type: 'tv', recent: false, limit: 20, offset: 0, mode: 'best', genres: ['Drama'] });
  });

  it('keeps a selected value that leaves the facet values without a type change', async () => {
    offer(['Western'], [1960]);
    const { result } = await ready();
    act(() => result.current.setGenres(['Western']));
    await waitFor(() => expect(result.current.loading).toBe(false));
    // Selecting the type already selected is not a type change.
    act(() => result.current.setType('all'));
    offer([], []);
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.genres).toEqual(['Western']);
  });

  it('clears the filters and returns to page 1 with clearFilters()', async () => {
    const { result } = await ready();
    act(() => {
      result.current.setGenres(['Drama']);
      result.current.setDecades([1970]);
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => result.current.setPage(2));
    await waitFor(() => expect(result.current.loading).toBe(false));
    vi.mocked(api.getSuggestions).mockClear();

    act(() => result.current.clearFilters());
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.genres).toEqual([]);
    expect(result.current.decades).toEqual([]);
    expect(result.current.page).toBe(1);
    expect(listCalls()).toEqual([{ type: 'all', recent: false, limit: 20, offset: 0, mode: 'best' }]);
  });

  it('does not reload when already empty filters are cleared', async () => {
    const { result } = await ready();

    act(() => {
      result.current.clearFilters();
      result.current.setGenres([]);
      result.current.setDecades([]);
    });

    expect(result.current.loading).toBe(false);
    expect(listCalls()).toEqual([]);
  });

  it('does not remember the filters', async () => {
    const first = await ready();
    act(() => first.result.current.setGenres(['Drama']));
    await waitFor(() => expect(first.result.current.loading).toBe(false));
    first.unmount();

    const second = renderHook(() => useSuggestions(true));
    await waitFor(() => expect(second.result.current.loading).toBe(false));
    expect(second.result.current.genres).toEqual([]);
  });

  it('exposes the facet values of the list response, or null when absent', async () => {
    const facets = { genres: [{ name: 'Drama', count: 4 }], decades: [{ decade: 1990, count: 2 }] };
    vi.mocked(api.getSuggestions).mockResolvedValue({ ...page([movieEntry(1)]), facets });
    const withFacets = renderHook(() => useSuggestions(true));
    await waitFor(() => expect(withFacets.result.current.loading).toBe(false));
    expect(withFacets.result.current.facets).toEqual(facets);
    withFacets.unmount();

    vi.mocked(api.getSuggestions).mockResolvedValue(page([movieEntry(1)]));
    const legacy = renderHook(() => useSuggestions(true));
    await waitFor(() => expect(legacy.result.current.loading).toBe(false));
    expect(legacy.result.current.facets).toBeNull();
  });
});

describe('useSuggestions: dismissing a title', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.mocked(api.getSuggestions).mockReset().mockResolvedValue(page([movieEntry(1), movieEntry(2)]));
    vi.mocked(api.getDismissedSuggestions).mockReset().mockResolvedValue({ data: [], total: 0, limit: 1, offset: 0, total_pages: 0 });
    vi.mocked(api.dismissSuggestion).mockReset().mockResolvedValue({ media_type: 'movie', tmdb_id: 1, dismissed_at: '2026-12-21T08:00:00Z' });
  });
  afterEach(() => {
    localStorage.clear();
  });

  it('reads the dismissed count when it loads', async () => {
    vi.mocked(api.getDismissedSuggestions).mockResolvedValue({ data: [], total: 7, limit: 1, offset: 0, total_pages: 7 });
    const { result } = renderHook(() => useSuggestions(true));

    await waitFor(() => expect(result.current.dismissedCount).toBe(7));
    expect(api.getDismissedSuggestions).toHaveBeenCalledWith({ limit: 1 }, expect.anything());
  });

  it('dismisses through the API, then reloads the zone, the list and the count', async () => {
    const { result } = renderHook(() => useSuggestions(true));
    await waitFor(() => expect(result.current.loading).toBe(false));
    vi.mocked(api.getSuggestions).mockClear();
    vi.mocked(api.getDismissedSuggestions).mockClear();
    vi.mocked(api.getSuggestions).mockResolvedValue(page([movieEntry(2), movieEntry(3)]));
    vi.mocked(api.getDismissedSuggestions).mockResolvedValue({ data: [], total: 1, limit: 1, offset: 0, total_pages: 1 });

    let ok = false;
    await act(async () => {
      ok = await result.current.dismiss(movieEntry(1));
    });

    expect(ok).toBe(true);
    expect(api.dismissSuggestion).toHaveBeenCalledWith('movie', 1);
    await waitFor(() => expect(result.current.list.map(e => e.tmdb_id)).toEqual([2, 3]));
    expect(zoneCalls()).toHaveLength(1);
    expect(listCalls()).toHaveLength(1);
    await waitFor(() => expect(result.current.dismissedCount).toBe(1));
    expect(result.current.dismissError).toBe(false);
  });

  it('keeps the previous cards visible while the list reloads', async () => {
    const { result } = renderHook(() => useSuggestions(true));
    await waitFor(() => expect(result.current.loading).toBe(false));

    let release: (value: SuggestionsPage) => void = () => {};
    vi.mocked(api.getSuggestions).mockReturnValue(new Promise<SuggestionsPage>(resolve => { release = resolve; }));
    await act(async () => {
      await result.current.dismiss(movieEntry(1));
    });

    await waitFor(() => expect(result.current.loading).toBe(true));
    expect(result.current.list.map(e => e.tmdb_id)).toEqual([1, 2]);

    await act(async () => release(page([movieEntry(2), movieEntry(3)])));
    await waitFor(() => expect(result.current.list.map(e => e.tmdb_id)).toEqual([2, 3]));
  });

  it('goes to the last page when the page the user was on no longer exists', async () => {
    vi.mocked(api.getSuggestions).mockImplementation(async options => {
      const offset = options?.offset ?? 0;
      if (options?.recent) return page([]);
      // 41 titles: page 3 holds one. After the dismissal there are 40: page 3 is gone.
      const total = dismissedOnce ? 40 : 41;
      const all = Array.from({ length: total }, (_, i) => movieEntry(i + 1));
      return { ...page(all.slice(offset, offset + 20), total), offset };
    });
    let dismissedOnce = false;
    const { result } = renderHook(() => useSuggestions(true));
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => result.current.setPage(3));
    await waitFor(() => expect(result.current.list.map(e => e.tmdb_id)).toEqual([41]));
    vi.mocked(api.getSuggestions).mockClear();

    dismissedOnce = true;
    await act(async () => {
      await result.current.dismiss(movieEntry(41));
    });

    await waitFor(() => expect(result.current.page).toBe(2));
    await waitFor(() => expect(result.current.list).toHaveLength(20));
    expect(result.current.list[0].tmdb_id).toBe(21);
    expect(listCalls().map(o => o?.offset)).toEqual([40, 20]);
    expect(result.current.total).toBe(40);
  });

  it('stays on the same page when it still exists', async () => {
    vi.mocked(api.getSuggestions).mockImplementation(async options => {
      if (options?.recent) return page([]);
      const all = Array.from({ length: 100 }, (_, i) => movieEntry(i + 1));
      const offset = options?.offset ?? 0;
      return page(all.slice(offset, offset + 20), 100);
    });
    const { result } = renderHook(() => useSuggestions(true));
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => result.current.setPage(3));
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.dismiss(movieEntry(45));
    });
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.page).toBe(3);
  });

  it('returns to page 1 when the last title of the list is dismissed', async () => {
    let remaining = 21;
    vi.mocked(api.getSuggestions).mockImplementation(async options => {
      if (options?.recent) return page([]);
      const all = Array.from({ length: remaining }, (_, i) => movieEntry(i + 1));
      const offset = options?.offset ?? 0;
      return page(all.slice(offset, offset + 20), remaining);
    });
    const { result } = renderHook(() => useSuggestions(true));
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => result.current.setPage(2));
    await waitFor(() => expect(result.current.list.map(e => e.tmdb_id)).toEqual([21]));

    remaining = 20;
    await act(async () => {
      await result.current.dismiss(movieEntry(21));
    });

    await waitFor(() => expect(result.current.page).toBe(1));
    await waitFor(() => expect(result.current.list).toHaveLength(20));
  });

  it('keeps the title and reports an error when the dismissal fails', async () => {
    const { result } = renderHook(() => useSuggestions(true));
    await waitFor(() => expect(result.current.loading).toBe(false));
    vi.mocked(api.getSuggestions).mockClear();
    vi.mocked(api.dismissSuggestion).mockRejectedValue(new Error('boom'));

    let ok = true;
    await act(async () => {
      ok = await result.current.dismiss(movieEntry(1));
    });

    expect(ok).toBe(false);
    expect(result.current.dismissError).toBe(true);
    expect(result.current.list.map(e => e.tmdb_id)).toEqual([1, 2]);
    expect(api.getSuggestions).not.toHaveBeenCalled();
    expect(result.current.error).toBe(false);

    act(() => result.current.clearDismissError());
    expect(result.current.dismissError).toBe(false);
  });

  it('clears an earlier dismissal error when a new dismissal is attempted', async () => {
    const { result } = renderHook(() => useSuggestions(true));
    await waitFor(() => expect(result.current.loading).toBe(false));
    vi.mocked(api.dismissSuggestion).mockRejectedValueOnce(new Error('boom'));
    await act(async () => {
      await result.current.dismiss(movieEntry(1));
    });
    expect(result.current.dismissError).toBe(true);

    await act(async () => {
      await result.current.dismiss(movieEntry(2));
    });

    expect(result.current.dismissError).toBe(false);
  });

  it('ignores a second dismissal of the same title while the first is in flight', async () => {
    const { result } = renderHook(() => useSuggestions(true));
    await waitFor(() => expect(result.current.loading).toBe(false));
    let finish: () => void = () => {};
    vi.mocked(api.dismissSuggestion).mockReturnValue(
      new Promise(resolve => { finish = () => resolve({ media_type: 'movie', tmdb_id: 1, dismissed_at: 'x' }); })
    );

    let first: Promise<boolean> = Promise.resolve(false);
    let second = true;
    await act(async () => {
      first = result.current.dismiss(movieEntry(1));
      second = await result.current.dismiss(movieEntry(1));
    });
    expect(second).toBe(false);
    expect(result.current.dismissing.has('movie:1')).toBe(true);

    await act(async () => {
      finish();
      await first;
    });

    expect(api.dismissSuggestion).toHaveBeenCalledTimes(1);
    expect(result.current.dismissing.size).toBe(0);
  });
});
