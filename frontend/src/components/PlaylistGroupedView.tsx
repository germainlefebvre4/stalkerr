import { ChevronRight } from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MediaGroupItem, PlaylistItem } from '../types';
import { api } from '../services/api';
import { formatClock, getDateGroupLabel, groupEntriesByDay } from '../utils/date';
import { aggregateBadge, episodeLabel, groupKey, seasonRangeLabel, seriesBadgeLabel, stateBadge } from '../utils/playlistCards';
import type { PlaylistDisplay } from '../hooks/usePlaylistDisplay';
import { useIsMobile } from '../hooks/useMediaQuery';
import { Pagination } from './Pagination';
import { DayHeader } from './DayHeader';
import { SeriesCard } from './SeriesCard';
import { StatusBadge } from './StatusBadge';
import { TitleCard } from './TitleCard';

interface PlaylistGroupedViewProps {
  groups: MediaGroupItem[];
  groupsLoading: boolean;
  groupsTotal: number;
  groupsPage: number;
  setGroupsPage: React.Dispatch<React.SetStateAction<number>>;
  groupsLimit: number;
  display?: PlaylistDisplay;
  onOpenOverride: (item: PlaylistItem) => void;
  onResetPipeline: (id: number, contentType: string) => void;
  onRowClick?: (item: PlaylistItem) => void;
  /** Album: a movie or series card was activated; `trigger` is the element to refocus on close. */
  onOpenTitle?: (group: MediaGroupItem, title: string, trigger: HTMLElement) => void;
  selectedKey?: string | null;
}

const EXPANDED_LIMIT = 25;

export function PlaylistGroupedView({
  groups,
  groupsLoading,
  groupsTotal,
  groupsPage,
  setGroupsPage,
  groupsLimit,
  display = 'list',
  onOpenOverride,
  onResetPipeline,
  onRowClick,
  onOpenTitle,
  selectedKey,
}: PlaylistGroupedViewProps) {
  const { t, i18n } = useTranslation('playlist');
  const isMobile = useIsMobile();

  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [expandedItems, setExpandedItems] = useState<PlaylistItem[]>([]);
  const [expandedTotal, setExpandedTotal] = useState(0);
  const [expandedLoading, setExpandedLoading] = useState(false);
  const [expandedPage, setExpandedPage] = useState(1);
  const expandedRef = useRef<HTMLElement | null>(null);
  const setExpandedRef = useCallback((element: HTMLElement | null) => { expandedRef.current = element; }, []);

  const expandedGroup = groups.find(g => groupKey(g) === expandedKey) || null;

  useEffect(() => {
    if (!expandedGroup) return;
    // Re-fetches on group identity/page change (keyed on expandedKey, not the
    // group object, which churns on every parent refetch). Deferred a tick to
    // avoid synchronous cascading renders from an effect.
    void Promise.resolve().then(() => {
      setExpandedLoading(true);
      return api.getGroupItems(expandedGroup, expandedPage, EXPANDED_LIMIT)
        .then(data => {
          setExpandedItems(data.data || []);
          setExpandedTotal(data.total || 0);
        })
        .catch(() => {})
        .finally(() => setExpandedLoading(false));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expandedKey, expandedPage]);

  const toggleExpand = (group: MediaGroupItem) => {
    const key = groupKey(group);
    if (expandedKey === key) {
      setExpandedKey(null);
      return;
    }
    setExpandedKey(key);
    setExpandedPage(1);
  };

  const titleFor = (group: MediaGroupItem): string => {
    if (group.type === 'unmatched_movies') return t('grouped.unmatchedMovies');
    if (group.type === 'unmatched_tvshows') return t('grouped.unmatchedTVShows');
    return group.title || '';
  };

  const dayGroups = groupEntriesByDay(groups, g => g.latest_activity);
  const dayLabel = (date: Date) => getDateGroupLabel(date, t, i18n.language);

  const placeholder = groupsLoading
    ? t('grouped.table.loading')
    : groups.length === 0 ? t('grouped.table.empty') : null;

  const pagination = (
    <Pagination total={groupsTotal} page={groupsPage} setPage={setGroupsPage} limit={groupsLimit} />
  );

  const meta = (group: MediaGroupItem): string => {
    const season = seasonRangeLabel(group.season_start, group.season_end);
    return group.type === 'movie'
      ? String(group.year ?? '')
      : [t('cards.episodes', { count: group.item_count ?? 0 }), season].filter(Boolean).join(' · ');
  };

  if (display === 'album') {
    // Cards already on screen stay while refetching, so a resize does not blink.
    if (groups.length === 0) return <div className="mobile-list-empty">{placeholder}</div>;
    return (
      <div aria-busy={groupsLoading}>
        {dayGroups.map((day, index) => (
          <React.Fragment key={index}>
            <DayHeader label={dayLabel(day.date)} count={day.entries.length} />
            <div className="album-grid">
              {day.entries.map(group => {
                const key = groupKey(group);
                const title = titleFor(group);
                if (group.type === 'movie') {
                  return (
                    <TitleCard
                      key={key}
                      model={{
                        key,
                        title,
                        meta: String(group.year ?? ''),
                        state: aggregateBadge(group.state_counts)?.state ?? 'processed',
                        posterPath: group.poster_path,
                      }}
                      onOpen={() => onOpenTitle?.(group, title, document.activeElement as HTMLElement)}
                    />
                  );
                }
                return (
                  <SeriesCard
                    key={key}
                    group={group}
                    title={title}
                    selected={selectedKey === key}
                    onOpen={() => onOpenTitle?.(group, title, document.activeElement as HTMLElement)}
                  />
                );
              })}
            </div>
          </React.Fragment>
        ))}
        {pagination}
      </div>
    );
  }

  const renderEpisodes = (asRows: boolean) => {
    if (expandedLoading) {
      return asRows
        ? <tr><td colSpan={4} className="control-hint table-note table-note--tight">{t('table.loading')}</td></tr>
        : <div className="mobile-episodes-note">{t('table.loading')}</div>;
    }
    const entries = expandedItems.map(item => {
      const label = episodeLabel(item) ?? item.tvg_name;
      const info = stateBadge(item.state);
      const badge = info && <StatusBadge kind={info.kind} label={t(`cards.badge.${info.labelKey}`)} />;
      return asRows ? (
        <tr key={item.id} className="episode-row clickable-row" onClick={() => onRowClick?.(item)}>
          <td className="tabular">{episodeLabel(item) ?? item.tvg_name}</td>
          <td colSpan={2} className="cell-muted">{episodeLabel(item) ? item.tvg_name : ''}</td>
          <td>
            <div className="row-inline row-inline--end">
              {badge}
              <button
                type="button"
                className="btn-primary"
                title={t('table.actions.correctTitle')}
                onClick={e => { e.stopPropagation(); onOpenOverride(item); }}
              >
                {item.override_by ? t('table.actions.correct') : t('table.actions.associate')}
              </button>
              <button
                type="button"
                className="btn-secondary"
                title={t('table.actions.resetTitle')}
                onClick={e => { e.stopPropagation(); onResetPipeline(item.id, item.content_type); }}
              >
                {t('table.actions.reset')}
              </button>
            </div>
          </td>
        </tr>
      ) : (
        <li key={item.id}>
          <button type="button" className="mobile-episode-row" onClick={() => onRowClick?.(item)}>
            <span className="mobile-episode-label tabular">{label}</span>
            {badge}
            <span className="mobile-episode-time tabular">{formatClock(item.created_at, i18n.language)}</span>
          </button>
        </li>
      );
    });
    return asRows ? entries : <ul className="mobile-episode-list">{entries}</ul>;
  };

  const expandedPagination = expandedTotal > EXPANDED_LIMIT && (
    <Pagination total={expandedTotal} page={expandedPage} setPage={setExpandedPage} limit={EXPANDED_LIMIT} anchorRef={expandedRef} />
  );

  const rowKeyDown = (event: React.KeyboardEvent, group: MediaGroupItem) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      toggleExpand(group);
    }
  };

  if (isMobile) {
    return (
      <div>
        {placeholder ? (
          <div className="mobile-list-empty">{placeholder}</div>
        ) : (
          dayGroups.map((day, index) => (
            <React.Fragment key={index}>
              <DayHeader label={dayLabel(day.date)} count={day.entries.length} />
              {day.entries.map(group => {
                const key = groupKey(group);
                const isExpanded = expandedKey === key;
                return (
                  <div key={key} className={`mobile-list-group${isExpanded ? ' is-open' : ''}`}>
                    <div
                      ref={isExpanded ? setExpandedRef : undefined}
                      className="mobile-list-card"
                      role="button"
                      tabIndex={0}
                      aria-expanded={isExpanded}
                      onClick={() => toggleExpand(group)}
                      onKeyDown={e => rowKeyDown(e, group)}
                    >
                      <div className="mobile-list-card-main">
                        <span className="mobile-list-card-title">{titleFor(group)}</span>
                        <span className="mobile-list-card-subtitle tabular">{meta(group)}</span>
                      </div>
                      <ChevronRight size={14} className={`row-chevron${isExpanded ? ' is-open' : ''}`} aria-hidden="true" />
                    </div>
                    {isExpanded && (
                      <div className="mobile-episodes">
                        {renderEpisodes(false)}
                        {expandedPagination}
                      </div>
                    )}
                  </div>
                );
              })}
            </React.Fragment>
          ))
        )}
        {pagination}
      </div>
    );
  }

  return (
    <div>
      <div className="table-flush table-frame">
        <table className="custom-table">
          <thead>
            <tr>
              <th>{t('grouped.table.headers.title')}</th>
              <th>{t('grouped.table.headers.episodes')}</th>
              <th>{t('grouped.table.headers.state')}</th>
              <th className="cell-end">{t('grouped.table.headers.latest')}</th>
            </tr>
          </thead>
          <tbody>
            {placeholder ? (
              <tr>
                <td colSpan={4} className="table-note">
                  <span>{placeholder}</span>
                </td>
              </tr>
            ) : (
              dayGroups.map((day, index) => (
                <React.Fragment key={index}>
                  <tr>
                    <td colSpan={4} className="date-group-header">
                      <DayHeader label={dayLabel(day.date)} count={day.entries.length} />
                    </td>
                  </tr>
                  {day.entries.map(group => {
                    const key = groupKey(group);
                    const isExpanded = expandedKey === key;
                    const title = titleFor(group);
                    const isMovie = group.type === 'movie';
                    const aggregate = aggregateBadge(group.state_counts);
                    const badge = isMovie
                      ? aggregate && { kind: aggregate.kind, label: t(`cards.badge.${aggregate.labelKey}`) }
                      : seriesBadgeLabel(t, group);
                    return (
                      <React.Fragment key={key}>
                        <tr
                          ref={isExpanded ? setExpandedRef : undefined}
                          className="clickable-row"
                          tabIndex={0}
                          aria-expanded={isExpanded}
                          aria-label={t('list.expand', { title })}
                          onClick={() => toggleExpand(group)}
                          onKeyDown={e => rowKeyDown(e, group)}
                        >
                          <td>
                            <span className="row-name">
                              <ChevronRight size={14} className="row-chevron" aria-hidden="true" />
                              <span className="row-title">{title}</span>
                              {group.year != null && <span className="control-hint tabular">({group.year})</span>}
                            </span>
                          </td>
                          <td className="tabular cell-muted">{isMovie ? '—' : meta(group) || '—'}</td>
                          <td className="cell-muted">{badge ? <StatusBadge kind={badge.kind} label={badge.label} /> : '—'}</td>
                          <td className="tabular cell-muted cell-end">
                            {formatClock(group.latest_activity, i18n.language)}
                          </td>
                        </tr>
                        {isExpanded && renderEpisodes(true)}
                        {isExpanded && expandedPagination && (
                          <tr><td colSpan={4}>{expandedPagination}</td></tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </React.Fragment>
              ))
            )}
          </tbody>
        </table>
      </div>
      {pagination}
    </div>
  );
}
