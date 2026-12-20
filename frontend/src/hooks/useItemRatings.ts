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
  const active = enabled && itemId != null;
  // The result is keyed by item id: a value for another item is never returned.
  const [state, setState] = useState<{ itemId: number; ratings: ItemRatings | null } | null>(null);

  useEffect(() => {
    if (!active || itemId == null) return;

    const controller = new AbortController();
    let cancelled = false;

    // Starting the request inside a promise chain turns even a synchronous
    // failure into "no ratings" instead of an exception in the panel.
    Promise.resolve()
      .then(() => (cancelled ? null : api.getItemRatings(itemId, controller.signal)))
      .then(ratings => {
        if (!cancelled && ratings) setState({ itemId, ratings });
      })
      .catch(() => {
        if (!cancelled) setState({ itemId, ratings: null });
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [active, itemId]);

  if (!active) return { ratings: null, loading: false };
  if (state?.itemId !== itemId) return { ratings: null, loading: true };
  return { ratings: state.ratings, loading: false };
}
