import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useDismissedSuggestions, DISMISSED_PAGE_SIZE } from './useDismissedSuggestions';
import { api } from '../services/api';
import { DismissedSuggestion, DismissedSuggestionsPage } from '../types';

vi.mock('../services/api', () => ({
  api: {
    getDismissedSuggestions: vi.fn(),
    restoreSuggestion: vi.fn(),
  },
}));

function dismissed(id: number, extra: Partial<DismissedSuggestion> = {}): DismissedSuggestion {
  return { media_type: 'movie', tmdb_id: id, dismissed_at: '2026-12-01T10:00:00Z', title: `Title ${id}`, year: 1999, ...extra };
}

function page(items: DismissedSuggestion[], total = items.length): DismissedSuggestionsPage {
  return { data: items, total, limit: DISMISSED_PAGE_SIZE, offset: 0, total_pages: Math.ceil(total / DISMISSED_PAGE_SIZE) };
}

describe('useDismissedSuggestions', () => {
  beforeEach(() => {
    vi.mocked(api.getDismissedSuggestions).mockReset().mockResolvedValue(page([dismissed(1), dismissed(2)]));
    vi.mocked(api.restoreSuggestion).mockReset().mockResolvedValue(undefined);
  });

  it('loads the first page of dismissed titles', async () => {
    const { result } = renderHook(() => useDismissedSuggestions(true));

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.items.map(i => i.tmdb_id)).toEqual([1, 2]);
    expect(result.current.total).toBe(2);
    expect(result.current.error).toBe(false);
    expect(api.getDismissedSuggestions).toHaveBeenCalledWith({ limit: DISMISSED_PAGE_SIZE, offset: 0 }, expect.anything());
  });

  it('requests nothing while the view is closed, and loads when it opens', async () => {
    const { result, rerender } = renderHook(({ open }) => useDismissedSuggestions(open), { initialProps: { open: false } });
    await act(async () => {
      await Promise.resolve();
    });
    expect(api.getDismissedSuggestions).not.toHaveBeenCalled();

    rerender({ open: true });
    await waitFor(() => expect(result.current.items).toHaveLength(2));
  });

  it('paginates with the page size as the offset step', async () => {
    vi.mocked(api.getDismissedSuggestions).mockResolvedValue(page([dismissed(21)], 45));
    const { result } = renderHook(() => useDismissedSuggestions(true));
    await waitFor(() => expect(result.current.loading).toBe(false));

    act(() => result.current.setPage(3));
    await waitFor(() => expect(api.getDismissedSuggestions).toHaveBeenLastCalledWith({ limit: DISMISSED_PAGE_SIZE, offset: 40 }, expect.anything()));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.page).toBe(3);
  });

  it('restores a title: calls the API, reloads the list and tells the owner', async () => {
    const onRestored = vi.fn();
    const { result } = renderHook(() => useDismissedSuggestions(true, onRestored));
    await waitFor(() => expect(result.current.loading).toBe(false));
    vi.mocked(api.getDismissedSuggestions).mockResolvedValue(page([dismissed(2)]));

    let ok = false;
    await act(async () => {
      ok = await result.current.restore(dismissed(1));
    });

    expect(ok).toBe(true);
    expect(api.restoreSuggestion).toHaveBeenCalledWith('movie', 1);
    expect(onRestored).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(result.current.items.map(i => i.tmdb_id)).toEqual([2]));
    expect(result.current.total).toBe(1);
    expect(result.current.restoreError).toBe(false);
  });

  it('ends on the empty case when the last title is restored', async () => {
    vi.mocked(api.getDismissedSuggestions).mockResolvedValue(page([dismissed(1)]));
    const { result } = renderHook(() => useDismissedSuggestions(true));
    await waitFor(() => expect(result.current.items).toHaveLength(1));
    vi.mocked(api.getDismissedSuggestions).mockResolvedValue(page([]));

    await act(async () => {
      await result.current.restore(dismissed(1));
    });

    await waitFor(() => expect(result.current.items).toEqual([]));
    expect(result.current.total).toBe(0);
    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBe(false);
  });

  it('goes to the last page when the restored title was alone on its page', async () => {
    let totalNow = 21;
    vi.mocked(api.getDismissedSuggestions).mockImplementation(async options => {
      const offset = options?.offset ?? 0;
      const all = Array.from({ length: totalNow }, (_, i) => dismissed(i + 1));
      return page(all.slice(offset, offset + DISMISSED_PAGE_SIZE), totalNow);
    });
    const { result } = renderHook(() => useDismissedSuggestions(true));
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => result.current.setPage(2));
    await waitFor(() => expect(result.current.items.map(i => i.tmdb_id)).toEqual([21]));

    totalNow = 20;
    await act(async () => {
      await result.current.restore(dismissed(21));
    });

    await waitFor(() => expect(result.current.page).toBe(1));
    await waitFor(() => expect(result.current.items).toHaveLength(20));
  });

  it('keeps the title listed and reports an error when the restoration fails', async () => {
    const onRestored = vi.fn();
    const { result } = renderHook(() => useDismissedSuggestions(true, onRestored));
    await waitFor(() => expect(result.current.loading).toBe(false));
    vi.mocked(api.restoreSuggestion).mockRejectedValue(new Error('boom'));
    vi.mocked(api.getDismissedSuggestions).mockClear();

    let ok = true;
    await act(async () => {
      ok = await result.current.restore(dismissed(1));
    });

    expect(ok).toBe(false);
    expect(result.current.restoreError).toBe(true);
    expect(result.current.items.map(i => i.tmdb_id)).toEqual([1, 2]);
    expect(onRestored).not.toHaveBeenCalled();
    expect(api.getDismissedSuggestions).not.toHaveBeenCalled();

    act(() => result.current.clearRestoreError());
    expect(result.current.restoreError).toBe(false);
  });

  it('ignores a second restoration of the same title while the first is in flight', async () => {
    const { result } = renderHook(() => useDismissedSuggestions(true));
    await waitFor(() => expect(result.current.loading).toBe(false));
    let finish: () => void = () => {};
    vi.mocked(api.restoreSuggestion).mockReturnValue(new Promise<void>(resolve => { finish = resolve; }));

    let first: Promise<boolean> = Promise.resolve(false);
    let second = true;
    await act(async () => {
      first = result.current.restore(dismissed(1));
      second = await result.current.restore(dismissed(1));
    });
    expect(second).toBe(false);
    expect(result.current.restoring.has('movie:1')).toBe(true);

    await act(async () => {
      finish();
      await first;
    });

    expect(api.restoreSuggestion).toHaveBeenCalledTimes(1);
    expect(result.current.restoring.size).toBe(0);
  });

  it('exposes an error and recovers through reload()', async () => {
    vi.mocked(api.getDismissedSuggestions).mockRejectedValue(new Error('boom'));
    const { result } = renderHook(() => useDismissedSuggestions(true));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe(true);

    vi.mocked(api.getDismissedSuggestions).mockResolvedValue(page([dismissed(9)]));
    act(() => result.current.reload());

    await waitFor(() => expect(result.current.error).toBe(false));
    await waitFor(() => expect(result.current.items).toHaveLength(1));
  });

  it('keeps a title that is no longer stored, with no title or year', async () => {
    vi.mocked(api.getDismissedSuggestions).mockResolvedValue(
      page([{ media_type: 'tv', tmdb_id: 777, dismissed_at: '2026-12-01T10:00:00Z' }])
    );
    const { result } = renderHook(() => useDismissedSuggestions(true));
    await waitFor(() => expect(result.current.items).toHaveLength(1));

    expect(result.current.items[0].title).toBeUndefined();

    await act(async () => {
      await result.current.restore(result.current.items[0]);
    });
    expect(api.restoreSuggestion).toHaveBeenCalledWith('tv', 777);
  });
});
