import { useCallback, useEffect, useState } from 'react';
import { api } from '../services/api';
import { SuggestionEntry, SuggestionsCoverage, SuggestionsLibrary, SuggestionType } from '../types';

/** localStorage key under which the selected media type is remembered. */
export const SUGGESTIONS_TYPE_STORAGE_KEY = 'stalkeer_suggestions_type';

export const SUGGESTIONS_ZONE_LIMIT = 12;
export const SUGGESTIONS_PAGE_SIZE = 20;

const VALID_TYPES: SuggestionType[] = ['all', 'movie', 'tv'];

function readStoredType(): SuggestionType {
  const stored = localStorage.getItem(SUGGESTIONS_TYPE_STORAGE_KEY);
  return VALID_TYPES.includes(stored as SuggestionType) ? (stored as SuggestionType) : 'all';
}

/**
 * State of the Suggestions tab: the "Recently processed" zone and the ranked,
 * paginated list, loaded in parallel for the selected media type.
 *
 * The type is read from localStorage in the state initializer, so the very
 * first request already uses the remembered type. Changing it returns the list
 * to page 1; paging only reloads the list, leaving the zone untouched.
 */
export function useSuggestions(isActive: boolean) {
  const [type, setTypeState] = useState<SuggestionType>(readStoredType);
  const [page, setPage] = useState(1);
  const [reloadToken, setReloadToken] = useState(0);

  const [zone, setZone] = useState<SuggestionEntry[]>([]);
  const [zoneLoading, setZoneLoading] = useState(true);
  const [zoneError, setZoneError] = useState(false);

  const [list, setList] = useState<SuggestionEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [coverage, setCoverage] = useState<SuggestionsCoverage | null>(null);
  const [library, setLibrary] = useState<SuggestionsLibrary | null>(null);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState(false);

  const setType = useCallback((next: SuggestionType) => {
    localStorage.setItem(SUGGESTIONS_TYPE_STORAGE_KEY, next);
    setTypeState(next);
    setPage(1);
  }, []);

  const reload = useCallback(() => setReloadToken(n => n + 1), []);

  // The highlight zone: depends on the type only, never on the page.
  useEffect(() => {
    if (!isActive) return;
    const controller = new AbortController();
    void Promise.resolve()
      .then(() => {
        setZoneLoading(true);
        setZoneError(false);
        return api.getSuggestions({ type, recent: true, limit: SUGGESTIONS_ZONE_LIMIT }, controller.signal);
      })
      .then(res => {
        if (controller.signal.aborted) return;
        setZone(res.data ?? []);
      })
      .catch(() => {
        if (!controller.signal.aborted) setZoneError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setZoneLoading(false);
      });
    return () => controller.abort();
  }, [isActive, type, reloadToken]);

  // The ranked list.
  useEffect(() => {
    if (!isActive) return;
    const controller = new AbortController();
    void Promise.resolve()
      .then(() => {
        setListLoading(true);
        setListError(false);
        return api.getSuggestions(
          { type, recent: false, limit: SUGGESTIONS_PAGE_SIZE, offset: (page - 1) * SUGGESTIONS_PAGE_SIZE },
          controller.signal
        );
      })
      .then(res => {
        if (controller.signal.aborted) return;
        setList(res.data ?? []);
        setTotal(res.total ?? 0);
        setCoverage(res.coverage ?? null);
        setLibrary(res.library ?? null);
      })
      .catch(() => {
        if (!controller.signal.aborted) setListError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setListLoading(false);
      });
    return () => controller.abort();
  }, [isActive, type, page, reloadToken]);

  return {
    type,
    setType,
    page,
    setPage,
    pageSize: SUGGESTIONS_PAGE_SIZE,
    zone,
    list,
    total,
    coverage,
    library,
    loading: listLoading || zoneLoading,
    error: listError || zoneError,
    reload,
  };
}
