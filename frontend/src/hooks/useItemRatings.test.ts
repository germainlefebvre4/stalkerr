import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { useItemRatings } from './useItemRatings';
import { api } from '../services/api';
import { ItemRatings } from '../types';

vi.mock('../services/api', () => ({
  api: {
    getItemRatings: vi.fn(),
  },
}));

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const ratingsA: ItemRatings = { tmdb: { score: 86, votes: 10 } };
const ratingsB: ItemRatings = { tmdb: { score: 40, votes: 5 } };

describe('useItemRatings', () => {
  afterEach(() => {
    vi.resetAllMocks();
  });

  it('does not request anything when disabled or without an item', () => {
    const { result: disabled } = renderHook(() => useItemRatings(1, false));
    const { result: none } = renderHook(() => useItemRatings(null, true));

    expect(api.getItemRatings).not.toHaveBeenCalled();
    expect(disabled.current).toEqual({ ratings: null, loading: false });
    expect(none.current).toEqual({ ratings: null, loading: false });
  });

  it('reports loading, then the ratings', async () => {
    vi.mocked(api.getItemRatings).mockResolvedValue(ratingsA);

    const { result } = renderHook(() => useItemRatings(1, true));
    expect(result.current).toEqual({ ratings: null, loading: true });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.ratings).toEqual(ratingsA);
    expect(api.getItemRatings).toHaveBeenCalledWith(1, expect.any(AbortSignal));
  });

  it('discards a slow response for item A that arrives after item B was selected', async () => {
    const slowA = deferred<ItemRatings>();
    const fastB = deferred<ItemRatings>();
    vi.mocked(api.getItemRatings).mockImplementation((id: number) =>
      id === 1 ? slowA.promise : fastB.promise,
    );

    const { result, rerender } = renderHook(({ id }) => useItemRatings(id, true), { initialProps: { id: 1 } });
    rerender({ id: 2 });

    // Item A's response arrives late, while B is still loading: never shown.
    slowA.resolve(ratingsA);
    await Promise.resolve();
    expect(result.current).toEqual({ ratings: null, loading: true });

    fastB.resolve(ratingsB);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.ratings).toEqual(ratingsB);
  });

  it('aborts the in-flight request when the selection changes', async () => {
    const signals: AbortSignal[] = [];
    vi.mocked(api.getItemRatings).mockImplementation((_id: number, signal?: AbortSignal) => {
      if (signal) signals.push(signal);
      return new Promise<ItemRatings>(() => {});
    });

    const { rerender } = renderHook(({ id }) => useItemRatings(id, true), { initialProps: { id: 1 } });
    await waitFor(() => expect(signals).toHaveLength(1));
    expect(signals[0].aborted).toBe(false);
    rerender({ id: 2 });
    expect(signals[0].aborted).toBe(true);
    await waitFor(() => expect(signals).toHaveLength(2));
    expect(signals[1].aborted).toBe(false);
  });

  it('yields empty ratings and no error state when the request fails', async () => {
    vi.mocked(api.getItemRatings).mockRejectedValue(new Error('boom'));

    const { result } = renderHook(() => useItemRatings(1, true));
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current).toEqual({ ratings: null, loading: false });
    expect(Object.keys(result.current)).not.toContain('error');
  });

  it('never sends a request for a selection that was replaced before it started', async () => {
    vi.mocked(api.getItemRatings).mockResolvedValue(ratingsB);
    const { result, rerender } = renderHook(({ id }) => useItemRatings(id, true), { initialProps: { id: 1 } });
    rerender({ id: 2 });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(vi.mocked(api.getItemRatings).mock.calls.map(c => c[0])).toEqual([2]);
  });

  it('does not expose item A ratings after switching to a disabled state', async () => {
    vi.mocked(api.getItemRatings).mockResolvedValue(ratingsA);
    const { result, rerender } = renderHook(({ enabled }) => useItemRatings(1, enabled), { initialProps: { enabled: true } });
    await waitFor(() => expect(result.current.ratings).toEqual(ratingsA));

    rerender({ enabled: false });
    expect(result.current).toEqual({ ratings: null, loading: false });
  });
});
