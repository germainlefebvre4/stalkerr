import { useEffect, useState } from 'react';
import { api } from '../services/api';
import { ItemRatings } from '../types';

export interface UseItemRatingsResult {
  /** `null` while nothing is available: not loaded yet, disabled, or the request failed. */
  ratings: ItemRatings | null;
  loading: boolean;
}

/**
 * Loads the ratings of an item for the details sidepanel.
 *
 * Ratings are strictly additive: a failed request resolves to "no ratings"
 * (no error state, nothing thrown) so the panel never shows or reacts to an
 * error. When `itemId` changes or the component unmounts, the in-flight
 * request is aborted and its late response is discarded, so only the
 * currently selected item's ratings are ever exposed.
 */
export function useItemRatings(itemId: number | null | undefined, enabled: boolean): UseItemRatingsResult {
  const key = enabled && itemId != null ? `item:${itemId}` : null;
  return useRatings(key, signal => api.getItemRatings(itemId!, signal));
}

/** `useItemRatings` for a title the playlist holds no item of. */
export function useTitleRatings(mediaType: 'movie' | 'tv', tmdbId: number | undefined, enabled: boolean): UseItemRatingsResult {
  const key = enabled && tmdbId ? `${mediaType}:${tmdbId}` : null;
  return useRatings(key, signal => api.getTitleRatings(mediaType, tmdbId!, signal));
}

/** `key` names what is asked for; `null` asks for nothing. */
function useRatings(key: string | null, request: (signal: AbortSignal) => Promise<ItemRatings>): UseItemRatingsResult {
  // The result is keyed: a value for another title is never returned.
  const [state, setState] = useState<{ key: string; ratings: ItemRatings | null } | null>(null);

  useEffect(() => {
    if (key === null) return;

    const controller = new AbortController();
    let cancelled = false;

    // Starting the request inside a promise chain turns even a synchronous
    // failure into "no ratings" instead of an exception in the panel.
    Promise.resolve()
      .then(() => (cancelled ? null : request(controller.signal)))
      .then(ratings => {
        if (!cancelled && ratings) setState({ key, ratings });
      })
      .catch(() => {
        if (!cancelled) setState({ key, ratings: null });
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
    // `request` is rebuilt on every render; `key` says when it asks for something else.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (key === null) return { ratings: null, loading: false };
  if (state?.key !== key) return { ratings: null, loading: true };
  return { ratings: state.ratings, loading: false };
}
