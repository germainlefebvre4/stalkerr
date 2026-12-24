import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../services/api';
import {
  SuggestionEntry,
  SuggestionMode,
  SuggestionsCoverage,
  SuggestionsFacets,
  SuggestionsLibrary,
  SuggestionType,
} from '../types';
import type { PlaylistDisplay } from './usePlaylistDisplay';

/** localStorage key under which the selected media type is remembered. */
export const SUGGESTIONS_TYPE_STORAGE_KEY = 'stalkeer_suggestions_type';
/** localStorage key under which the ordering mode ("Best" / "Discoveries") is remembered. */
export const SUGGESTIONS_MODE_STORAGE_KEY = 'stalkeer_suggestions_mode';

/** localStorage key under which the presentation (list or album) is remembered. */
export const SUGGESTIONS_DISPLAY_STORAGE_KEY = 'stalkeer_suggestions_display';

/** localStorage key under which the last consulted section is remembered. */
export const SUGGESTIONS_SECTION_STORAGE_KEY = 'stalkeer_suggestions_section';

/** The two sections of the page: "Recently processed" and the ranked (or weekly) list. */
export type SuggestionSection = 'recent' | 'ranked';

export const SUGGESTIONS_ZONE_LIMIT = 12;
export const SUGGESTIONS_PAGE_SIZE = 20;

// Shared empty selections: clearing an already empty filter must not reload the list.
const NO_GENRES: readonly string[] = [];
const NO_DECADES: readonly number[] = [];

const VALID_TYPES: SuggestionType[] = ['all', 'movie', 'tv'];
const VALID_MODES: SuggestionMode[] = ['best', 'discoveries'];

function readStoredType(): SuggestionType {
  const stored = localStorage.getItem(SUGGESTIONS_TYPE_STORAGE_KEY);
  return VALID_TYPES.includes(stored as SuggestionType) ? (stored as SuggestionType) : 'all';
}

function readStoredMode(): SuggestionMode {
  const stored = localStorage.getItem(SUGGESTIONS_MODE_STORAGE_KEY);
  return VALID_MODES.includes(stored as SuggestionMode) ? (stored as SuggestionMode) : 'best';
}

function readStoredDisplay(): PlaylistDisplay {
  return localStorage.getItem(SUGGESTIONS_DISPLAY_STORAGE_KEY) === 'album' ? 'album' : 'list';
}

function readStoredSection(): SuggestionSection {
  return localStorage.getItem(SUGGESTIONS_SECTION_STORAGE_KEY) === 'ranked' ? 'ranked' : 'recent';
}

/** Identity of a title, the same one the server uses for a dismissal. */
export function suggestionKey(entry: Pick<SuggestionEntry, 'media_type' | 'tmdb_id'>): string {
  return `${entry.media_type}:${entry.tmdb_id}`;
}

/**
 * State of the Suggestions tab: the "Recently processed" zone and the ranked,
 * paginated list, loaded in parallel for the selected media type.
 *
 * The display (list or album) and the section on screen are remembered too; they
 * only change the presentation, so they neither reload nor move the page. Both
 * sections are loaded whichever is on screen.
 *
 * The type and the ordering mode are read from localStorage in the state
 * initializers, so the very first request already uses the remembered values.
 * The genre and decade filters each hold any number of values and are not
 * remembered. Any change of type, mode or filter returns the list to page 1. A
 * type change keeps the selected values the new type also offers and drops the
 * others, which the first response for that type tells apart; paging only
 * reloads the list, leaving the zone untouched. The zone always asks for the type alone:
 * it ignores the mode and the filters.
 *
 * Dismissing a title reloads the zone, the list and the dismissed count. The
 * previous data stays on screen during that reload, and the page is clamped to
 * the last one when the page the user was on no longer exists.
 */
export function useSuggestions(isActive: boolean) {
  const [type, setTypeState] = useState<SuggestionType>(readStoredType);
  const [mode, setModeState] = useState<SuggestionMode>(readStoredMode);
  const [display, setDisplayState] = useState<PlaylistDisplay>(readStoredDisplay);
  const [section, setSectionState] = useState<SuggestionSection>(readStoredSection);
  const [genres, setGenresState] = useState(NO_GENRES);
  const [decades, setDecadesState] = useState(NO_DECADES);
  const [page, setPage] = useState(1);
  const [reloadToken, setReloadToken] = useState(0);

  const [zone, setZone] = useState<SuggestionEntry[]>([]);
  const [zoneLoading, setZoneLoading] = useState(true);
  const [zoneError, setZoneError] = useState(false);

  const [list, setList] = useState<SuggestionEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [coverage, setCoverage] = useState<SuggestionsCoverage | null>(null);
  const [library, setLibrary] = useState<SuggestionsLibrary | null>(null);
  const [facets, setFacets] = useState<SuggestionsFacets | null>(null);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState(false);

  const [dismissedCount, setDismissedCount] = useState(0);
  const [dismissError, setDismissError] = useState(false);
  const [dismissing, setDismissing] = useState<ReadonlySet<string>>(new Set());
  // Titles being dismissed, kept outside the state so a double click is ignored synchronously.
  const inFlight = useRef(new Set<string>());
  // Set by a type change until the facet values of the new type have been checked.
  const pruneSelection = useRef(false);

  const setType = useCallback((next: SuggestionType) => {
    if (next === type) return;
    localStorage.setItem(SUGGESTIONS_TYPE_STORAGE_KEY, next);
    pruneSelection.current = true;
    setTypeState(next);
    setPage(1);
  }, [type]);

  const setMode = useCallback((next: SuggestionMode) => {
    localStorage.setItem(SUGGESTIONS_MODE_STORAGE_KEY, next);
    setModeState(next);
    setPage(1);
  }, []);

  const setDisplay = useCallback((next: PlaylistDisplay) => {
    localStorage.setItem(SUGGESTIONS_DISPLAY_STORAGE_KEY, next);
    setDisplayState(next);
  }, []);

  const setSection = useCallback((next: SuggestionSection) => {
    localStorage.setItem(SUGGESTIONS_SECTION_STORAGE_KEY, next);
    setSectionState(next);
  }, []);

  const setGenres = useCallback((next: readonly string[]) => {
    setGenresState(next.length > 0 ? next : NO_GENRES);
    setPage(1);
  }, []);

  const setDecades = useCallback((next: readonly number[]) => {
    setDecadesState(next.length > 0 ? next : NO_DECADES);
    setPage(1);
  }, []);

  const clearFilters = useCallback(() => {
    setGenresState(NO_GENRES);
    setDecadesState(NO_DECADES);
    setPage(1);
  }, []);

  const reload = useCallback(() => setReloadToken(n => n + 1), []);
  const clearDismissError = useCallback(() => setDismissError(false), []);

  // The highlight zone: depends on the type only, never on the page, the mode or the filters.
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
          {
            type,
            recent: false,
            limit: SUGGESTIONS_PAGE_SIZE,
            offset: (page - 1) * SUGGESTIONS_PAGE_SIZE,
            mode,
            ...(genres.length > 0 ? { genres } : {}),
            ...(decades.length > 0 ? { decades } : {}),
          },
          controller.signal
        );
      })
      .then(res => {
        if (controller.signal.aborted) return;
        const count = res.total ?? 0;
        setCoverage(res.coverage ?? null);
        setLibrary(res.library ?? null);
        setFacets(res.facets ?? null);
        if (pruneSelection.current && res.facets) {
          pruneSelection.current = false;
          const offeredGenres = new Set(res.facets.genres.map(g => g.name.toLowerCase()));
          const offeredDecades = new Set(res.facets.decades.map(d => d.decade));
          const keptGenres = genres.filter(name => offeredGenres.has(name.toLowerCase()));
          const keptDecades = decades.filter(decade => offeredDecades.has(decade));
          if (keptGenres.length < genres.length || keptDecades.length < decades.length) {
            // This list was filtered on values the type does not have: ask again without them.
            setGenresState(keptGenres.length > 0 ? keptGenres : NO_GENRES);
            setDecadesState(keptDecades.length > 0 ? keptDecades : NO_DECADES);
            return;
          }
        }
        setTotal(count);
        const lastPage = Math.max(1, Math.ceil(count / SUGGESTIONS_PAGE_SIZE));
        if (page > lastPage) {
          // The page vanished (a title was dismissed from the last page): go to the last one,
          // keeping the current cards on screen until its response replaces them.
          if (count === 0) setList([]);
          setPage(lastPage);
          return;
        }
        setList(res.data ?? []);
      })
      .catch(() => {
        if (!controller.signal.aborted) setListError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setListLoading(false);
      });
    return () => controller.abort();
  }, [isActive, type, mode, genres, decades, page, reloadToken]);

  // The number of dismissed titles, shown on the control of the dismissed titles view.
  useEffect(() => {
    if (!isActive) return;
    const controller = new AbortController();
    void api
      .getDismissedSuggestions({ limit: 1 }, controller.signal)
      .then(res => {
        if (!controller.signal.aborted) setDismissedCount(res.total ?? 0);
      })
      .catch(() => {
        // A missing count is not worth an error state: the control just keeps its last value.
      });
    return () => controller.abort();
  }, [isActive, reloadToken]);

  /**
   * Dismisses a title ("Not interested"). On success the lists and the count are
   * reloaded and true is returned; on failure the title stays where it is,
   * `dismissError` is set and false is returned.
   */
  const dismiss = useCallback(
    async (entry: Pick<SuggestionEntry, 'media_type' | 'tmdb_id'>): Promise<boolean> => {
      const key = suggestionKey(entry);
      if (inFlight.current.has(key)) return false;
      inFlight.current.add(key);
      setDismissing(new Set(inFlight.current));
      setDismissError(false);
      try {
        await api.dismissSuggestion(entry.media_type, entry.tmdb_id);
        setReloadToken(n => n + 1);
        return true;
      } catch {
        setDismissError(true);
        return false;
      } finally {
        inFlight.current.delete(key);
        setDismissing(new Set(inFlight.current));
      }
    },
    []
  );

  return {
    type,
    setType,
    mode,
    setMode,
    display,
    setDisplay,
    section,
    setSection,
    genres,
    setGenres,
    decades,
    setDecades,
    clearFilters,
    page,
    setPage,
    pageSize: SUGGESTIONS_PAGE_SIZE,
    zone,
    list,
    total,
    coverage,
    library,
    facets,
    dismissedCount,
    dismiss,
    dismissing,
    dismissError,
    clearDismissError,
    loading: listLoading || zoneLoading,
    error: listError || zoneError,
    reload,
  };
}
