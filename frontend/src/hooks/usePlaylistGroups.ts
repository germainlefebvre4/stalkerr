import { useState, useEffect, useCallback, useRef } from 'react';
import { api } from '../services/api';
import { MediaGroupItem } from '../types';
import { fitPageSize } from '../utils/gridPageSize';

export const GROUPS_LIMIT = 10;

/**
 * Fetches the grouped ("Films & Séries") playlist view, sharing the same
 * content-type/state/tmdb/search filters as the Items view (usePlaylist) but
 * owning its own pagination, since a group's position in the list is unrelated
 * to the Items view's page.
 */
export function usePlaylistGroups(
  active: boolean,
  contentType: 'all' | 'movies' | 'tvshows',
  stateFilter: string,
  search: string,
  searchName: string,
  tmdbFilter: 'all' | 'yes' | 'no',
  /** The album's column count, or 0 for the list display. */
  gridColumns = 0
) {
  const pageSize = fitPageSize(GROUPS_LIMIT, gridColumns);
  const latestRequest = useRef(0);
  const [groups, setGroups] = useState<MediaGroupItem[]>([]);
  const [groupsTotal, setGroupsTotal] = useState(0);
  const [groupsLoading, setGroupsLoading] = useState(false);
  const [groupsPage, setGroupsPage] = useState(1);

  // Reset to page 1 when a filter changes, but not on the initial mount.
  const didMount = useRef(false);
  useEffect(() => {
    if (!didMount.current) {
      didMount.current = true;
      return;
    }
    setGroupsPage(1);
  }, [contentType, stateFilter, search, searchName, tmdbFilter]);

  const fetchGroups = useCallback(() => {
    if (!active) return;
    const request = ++latestRequest.current;
    setGroupsLoading(true);
    api.getGroupedPlaylist(groupsPage, pageSize, contentType, stateFilter, search, searchName, tmdbFilter)
      .then(data => {
        if (request !== latestRequest.current) return;
        setGroups(data.data || []);
        setGroupsTotal(data.total || 0);
      })
      .catch(() => {})
      .finally(() => {
        if (request === latestRequest.current) setGroupsLoading(false);
      });
  }, [active, groupsPage, pageSize, contentType, stateFilter, search, searchName, tmdbFilter]);

  useEffect(() => {
    let superseded = false;
    void Promise.resolve().then(() => {
      if (!superseded) fetchGroups();
    });
    return () => { superseded = true; };
  }, [fetchGroups]);

  return {
    groups,
    groupsTotal,
    groupsLoading,
    groupsPage,
    setGroupsPage,
    groupsLimit: pageSize,
    fetchGroups,
  };
}
