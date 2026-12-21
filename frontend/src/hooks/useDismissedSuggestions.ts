import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../services/api';
import { DismissedSuggestion } from '../types';

export const DISMISSED_PAGE_SIZE = 20;

/** Identity of a dismissed title, the same one the server uses. */
export function dismissedKey(entry: Pick<DismissedSuggestion, 'media_type' | 'tmdb_id'>): string {
  return `${entry.media_type}:${entry.tmdb_id}`;
}

/**
 * State of the dismissed titles view: the dismissed titles, most recent first,
 * paginated, and the restoration of one of them.
 *
 * Nothing is requested while `isActive` is false (the view is closed). After a
 * restoration the list is reloaded and the page is clamped to the last one when
 * the page the user was on no longer exists. `onRestored` runs after each
 * successful restoration, so the owner can refresh what the restored title
 * affects (the suggestions list and the dismissed count).
 */
export function useDismissedSuggestions(isActive: boolean, onRestored?: () => void) {
  const [page, setPage] = useState(1);
  const [reloadToken, setReloadToken] = useState(0);
  const [items, setItems] = useState<DismissedSuggestion[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [restoreError, setRestoreError] = useState(false);
  const [restoring, setRestoring] = useState<ReadonlySet<string>>(new Set());
  const inFlight = useRef(new Set<string>());

  const onRestoredRef = useRef(onRestored);
  useEffect(() => {
    onRestoredRef.current = onRestored;
  }, [onRestored]);

  const reload = useCallback(() => setReloadToken(n => n + 1), []);
  const clearRestoreError = useCallback(() => setRestoreError(false), []);

  useEffect(() => {
    if (!isActive) return;
    const controller = new AbortController();
    void Promise.resolve()
      .then(() => {
        setLoading(true);
        setError(false);
        return api.getDismissedSuggestions(
          { limit: DISMISSED_PAGE_SIZE, offset: (page - 1) * DISMISSED_PAGE_SIZE },
          controller.signal
        );
      })
      .then(res => {
        if (controller.signal.aborted) return;
        const count = res.total ?? 0;
        setTotal(count);
        const lastPage = Math.max(1, Math.ceil(count / DISMISSED_PAGE_SIZE));
        if (page > lastPage) {
          if (count === 0) setItems([]);
          setPage(lastPage);
          return;
        }
        setItems(res.data ?? []);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [isActive, page, reloadToken]);

  /**
   * Restores a dismissed title: it leaves the view once the server confirms.
   * Returns false, with `restoreError` set and the title still listed, when the
   * request fails.
   */
  const restore = useCallback(
    async (entry: Pick<DismissedSuggestion, 'media_type' | 'tmdb_id'>): Promise<boolean> => {
      const key = dismissedKey(entry);
      if (inFlight.current.has(key)) return false;
      inFlight.current.add(key);
      setRestoring(new Set(inFlight.current));
      setRestoreError(false);
      try {
        await api.restoreSuggestion(entry.media_type, entry.tmdb_id);
        setReloadToken(n => n + 1);
        onRestoredRef.current?.();
        return true;
      } catch {
        setRestoreError(true);
        return false;
      } finally {
        inFlight.current.delete(key);
        setRestoring(new Set(inFlight.current));
      }
    },
    []
  );

  return {
    page,
    setPage,
    pageSize: DISMISSED_PAGE_SIZE,
    items,
    total,
    loading,
    error,
    restore,
    restoring,
    restoreError,
    clearRestoreError,
    reload,
  };
}
