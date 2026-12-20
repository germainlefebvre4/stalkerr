import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MediaGroupItem, PlaylistItem } from '../types';
import { api } from '../services/api';
import { formatClock, getDateGroupLabel, groupEntriesByDay } from '../utils/date';
import { aggregateBadge, episodeLabel, groupKey, inkIndex, seasonRangeLabel, seriesBadgeLabel, stateBadge } from '../utils/playlistCards';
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
  /** Album: a series card was activated; `trigger` is the element to refocus on close. */
  onOpenSeries?: (group: MediaGroupItem, title: string, trigger: HTMLElement) => void;
  selectedSeriesKey?: string | null;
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
  onOpenSeries,
  selectedSeriesKey,
}: PlaylistGroupedViewProps) {
  const { t, i18n } = useTranslation('playlist');
  const isMobile = useIsMobile();

  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [expandedItems, setExpandedItems] = useState<PlaylistItem[]>([]);
  const [expandedTotal, setExpandedTotal] = useState(0);
  const [expandedLoading, setExpandedLoading] = useState(false);
  const [expandedPage, setExpandedPage] = useState(1);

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

  const openMovie = (group: MediaGroupItem) => {
    api.getGroupItems(group, 1, 1)
      .then(data => { if (data.data?.[0]) onRowClick?.(data.data[0]); })
      .catch(() => {});
  };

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
    if (placeholder) return <div className="mobile-list-empty">{placeholder}</div>;
    return (
      <div>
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
                        timestamp: group.latest_activity,
                        state: aggregateBadge(group.state_counts).state,
                      }}
                      onOpen={() => openMovie(group)}
                    />
                  );
                }
                return (
                  <SeriesCard
                    key={key}
                    group={group}
                    title={title}
                    selected={selectedSeriesKey === key}
                    onOpen={() => onOpenSeries?.(group, title, document.activeElement as HTMLElement)}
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
        ? <tr><td colSpan={4} className="control-hint" style={{ padding: '1rem 2rem' }}>{t('table.loading')}</td></tr>
        : <div className="mobile-list-empty">{t('table.loading')}</div>;
    }
    return expandedItems.map(item => {
      const label = episodeLabel(item) ?? item.tvg_name;
      const info = stateBadge(item.state);
      const badge = <StatusBadge kind={info.kind} label={t(`cards.badge.${info.labelKey}`)} />;
      return asRows ? (
        <tr key={item.id} className="episode-row clickable-row" onClick={() => onRowClick?.(item)}>
          <td className="tabular">{episodeLabel(item) ?? item.tvg_name}</td>
          <td colSpan={2} style={{ color: 'var(--text-secondary)' }}>{episodeLabel(item) ? item.tvg_name : ''}</td>
          <td>
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', justifyContent: 'flex-end' }}>
              {badge}
              <button
                type="button"
                className="btn-primary"
                style={{ padding: '0.3rem 0.7rem', fontSize: '0.75rem' }}
                title={t('table.actions.correctTitle')}
                onClick={e => { e.stopPropagation(); onOpenOverride(item); }}
              >
                {item.override_by ? t('table.actions.correct') : t('table.actions.associate')}
              </button>
              <button
                type="button"
                className="btn-secondary"
                style={{ padding: '0.3rem 0.7rem', fontSize: '0.75rem' }}
                title={t('table.actions.resetTitle')}
                onClick={e => { e.stopPropagation(); onResetPipeline(item.id, item.content_type); }}
              >
                {t('table.actions.reset')}
              </button>
            </div>
          </td>
        </tr>
      ) : (
        <div key={item.id} className="mobile-list-card clickable-row" onClick={() => onRowClick?.(item)}>
          <div className="mobile-list-card-main">
            <span className="mobile-list-card-title tabular">{label}</span>
            <span className="mobile-list-card-subtitle">{formatClock(item.created_at, i18n.language)}</span>
          </div>
          {badge}
        </div>
      );
    });
  };

  const expandedPagination = expandedTotal > EXPANDED_LIMIT && (
    <Pagination total={expandedTotal} page={expandedPage} setPage={setExpandedPage} limit={EXPANDED_LIMIT} />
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
                  <React.Fragment key={key}>
                    <div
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
                      <span className="row-chevron" aria-hidden="true" style={{ transform: isExpanded ? 'rotate(90deg)' : 'none' }} />
                    </div>
                    {isExpanded && (
                      <div>
                        {renderEpisodes(false)}
                        {expandedPagination}
                      </div>
                    )}
                  </React.Fragment>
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
      <div className="table-flush" style={{ overflowX: 'auto', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)' }}>
        <table className="custom-table">
          <thead>
            <tr>
              <th>{t('grouped.table.headers.title')}</th>
              <th>{t('grouped.table.headers.episodes')}</th>
              <th>{t('grouped.table.headers.state')}</th>
              <th style={{ textAlign: 'right' }}>{t('grouped.table.headers.latest')}</th>
            </tr>
          </thead>
          <tbody>
            {placeholder ? (
              <tr>
                <td colSpan={4} style={{ padding: '4rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                  <span style={{ fontWeight: 600 }}>{placeholder}</span>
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
                      ? { kind: aggregate.kind, label: t(`cards.badge.${aggregate.labelKey}`) }
                      : seriesBadgeLabel(t, group);
                    return (
                      <React.Fragment key={key}>
                        <tr
                          className="clickable-row"
                          tabIndex={0}
                          aria-expanded={isExpanded}
                          aria-label={t('list.expand', { title })}
                          onClick={() => toggleExpand(group)}
                          onKeyDown={e => rowKeyDown(e, group)}
                        >
                          <td>
                            <span className="row-name">
                              <span className="row-chevron" aria-hidden="true" />
                              <span className={`row-swatch${isMovie ? '' : ' is-stacked'}`} data-ink={inkIndex(title)} aria-hidden="true" />
                              <span className="row-title">{title}</span>
                              {group.year != null && <span className="control-hint tabular">({group.year})</span>}
                            </span>
                          </td>
                          <td className="tabular" style={{ color: 'var(--text-secondary)' }}>{isMovie ? '—' : meta(group) || '—'}</td>
                          <td><StatusBadge kind={badge.kind} label={badge.label} /></td>
                          <td className="tabular" style={{ textAlign: 'right', color: 'var(--text-secondary)' }}>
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
