import React from 'react';
import { useTranslation } from 'react-i18next';
import { PlaylistItem } from '../types';
import { formatDate, getDateGroupLabel, groupEntriesByDay } from '../utils/date';
import {
  getProcessingStatus,
  getDownloadStatus,
  getProcessingStatusBadgeClass,
  getDownloadStatusBadgeClass,
} from '../utils/pipelineState';
import { itemMeta, itemTitle, inkIndex } from '../utils/playlistCards';
import type { PlaylistDisplay } from '../hooks/usePlaylistDisplay';
import { useIsMobile } from '../hooks/useMediaQuery';
import { DayHeader } from './DayHeader';
import { TitleCard } from './TitleCard';

interface PlaylistItemsTableProps {
  items: PlaylistItem[];
  loading: boolean;
  onOpenOverride: (item: PlaylistItem) => void;
  onResetPipeline: (id: number, contentType: string) => void;
  onRowClick?: (item: PlaylistItem) => void;
  /** Defaults to true: renders "Aujourd'hui"/"Hier"/date headers above created_at day boundaries. */
  showDateGroups?: boolean;
  /** "list" (default): table on desktop, stacked cards on mobile. "album": grid of title cards. */
  display?: PlaylistDisplay;
  sort?: string;
  order?: string;
  onSort?: (column: string) => void;
}

export function PlaylistItemsTable({
  items,
  loading,
  onOpenOverride,
  onResetPipeline,
  onRowClick,
  showDateGroups = true,
  display = 'list',
  sort,
  order,
  onSort,
}: PlaylistItemsTableProps) {
  const { t, i18n } = useTranslation('playlist');
  const isMobile = useIsMobile();

  // Day headers only make sense when ordered by processing date.
  const byDay = showDateGroups && (!sort || sort === 'created_at');
  const dayGroups = byDay
    ? groupEntriesByDay(items, item => item.created_at)
    : [{ date: new Date(), entries: items, headerless: true as const }];
  const dayLabel = (date: Date) => getDateGroupLabel(date, t, i18n.language);

  const stateLabels = (item: PlaylistItem) => {
    const processingStatus = getProcessingStatus(item.state);
    const downloadStatus = getDownloadStatus(item.state);
    return {
      processingStatus,
      downloadStatus,
      processingLabel: t(`stateFilter.${processingStatus}`),
      downloadLabel: downloadStatus === 'not_downloaded'
        ? t('pipelineStatus.notDownloaded')
        : t(`stateFilter.${downloadStatus}`),
    };
  };

  const renderSortableHeader = (column: string, label: string, style?: React.CSSProperties) => {
    if (!onSort) {
      return <th style={style}>{label}</th>;
    }
    const isActive = sort === column;
    return (
      <th
        onClick={() => onSort(column)}
        style={{ cursor: 'pointer', userSelect: 'none', ...style }}
        title={t('table.sortBy', { column: label })}
        aria-sort={isActive ? (order === 'asc' ? 'ascending' : 'descending') : undefined}
      >
        {label}
        {isActive && (
          <span style={{ marginLeft: '0.35rem', display: 'inline-block' }} aria-hidden="true">
            {order === 'asc' ? '▲' : '▼'}
          </span>
        )}
      </th>
    );
  };

  if (display === 'album') {
    if (loading) return <div className="mobile-list-empty">{t('table.loading')}</div>;
    if (items.length === 0) return <div className="mobile-list-empty">{t('table.empty')}</div>;
    return (
      <div>
        {dayGroups.map((group, index) => (
          <React.Fragment key={index}>
            {byDay && <DayHeader label={dayLabel(group.date)} count={group.entries.length} />}
            <div className="album-grid">
              {group.entries.map(item => (
                <TitleCard
                  key={item.id}
                  model={{
                    key: String(item.id),
                    title: itemTitle(item),
                    meta: itemMeta(item),
                    timestamp: item.created_at,
                    state: item.state,
                  }}
                  onOpen={() => onRowClick?.(item)}
                />
              ))}
            </div>
          </React.Fragment>
        ))}
      </div>
    );
  }

  if (isMobile) {
    return (
      <div>
        {loading ? (
          <div className="mobile-list-empty">{t('table.loading')}</div>
        ) : items.length === 0 ? (
          <div className="mobile-list-empty">{t('table.empty')}</div>
        ) : (
          dayGroups.map((group, groupIndex) => (
            <React.Fragment key={groupIndex}>
              {byDay && <DayHeader label={dayLabel(group.date)} count={group.entries.length} />}
              {group.entries.map(item => {
                const { processingStatus, downloadStatus, processingLabel, downloadLabel } = stateLabels(item);
                return (
                  <div key={item.id} className="mobile-list-card" onClick={() => onRowClick?.(item)}>
                    <div className="mobile-list-card-main">
                      <span className="mobile-list-card-title">{item.tvg_name}</span>
                      <span className="mobile-list-card-subtitle">{itemMeta(item)}</span>
                    </div>
                    <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                      <span
                        className={`status-dot ${getProcessingStatusBadgeClass(processingStatus)}`}
                        role="img"
                        title={processingLabel}
                        aria-label={processingLabel}
                      />
                      <span
                        className={`status-dot ${getDownloadStatusBadgeClass(downloadStatus)}`}
                        role="img"
                        title={downloadLabel}
                        aria-label={downloadLabel}
                      />
                    </div>
                  </div>
                );
              })}
            </React.Fragment>
          ))
        )}
      </div>
    );
  }

  const columnCount = 6;
  return (
    <div className="table-flush" style={{ overflowX: 'auto', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)' }}>
      <table className="custom-table">
        <thead>
          <tr>
            {renderSortableHeader('tvg_name', t('table.headers.mediaName'))}
            {renderSortableHeader('tmdb_title', t('table.headers.tmdbEnrichment'))}
            {renderSortableHeader('state', t('table.headers.pipelineState'))}
            {renderSortableHeader('created_at', t('table.headers.createdAt'))}
            {renderSortableHeader('downloaded_at', t('table.headers.downloadedAt'))}
            <th style={{ textAlign: 'right' }}>{t('table.headers.actions')}</th>
          </tr>
        </thead>
        <tbody>
          {loading ? (
            <tr>
              <td colSpan={columnCount} style={{ padding: '4rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                <span style={{ fontWeight: 600 }}>{t('table.loading')}</span>
              </td>
            </tr>
          ) : items.length === 0 ? (
            <tr>
              <td colSpan={columnCount} style={{ padding: '4rem', textAlign: 'center', color: 'var(--text-secondary)' }}>{t('table.empty')}</td>
            </tr>
          ) : (
            dayGroups.map((group, groupIndex) => (
              <React.Fragment key={groupIndex}>
                {byDay && (
                  <tr>
                    <td colSpan={columnCount} className="date-group-header">
                      <DayHeader label={dayLabel(group.date)} count={group.entries.length} />
                    </td>
                  </tr>
                )}
                {group.entries.map(item => {
                  const tmdb = item.content_type === 'movies' ? item.movie : item.tvshow;
                  const { processingStatus, downloadStatus } = stateLabels(item);
                  const downloadLabel = downloadStatus === 'not_downloaded' ? t('pipelineStatus.notDownloaded') : downloadStatus;
                  return (
                    <tr key={item.id} className={onRowClick ? 'clickable-row' : undefined} onClick={() => onRowClick?.(item)}>
                      <td>
                        <span className="row-name">
                          <span className="row-swatch" data-ink={inkIndex(itemTitle(item))} aria-hidden="true" />
                          <span className="row-title">{item.tvg_name}</span>
                        </span>
                      </td>
                      <td>
                        {tmdb ? (
                          <div>
                            <strong style={{ color: 'var(--accent-text)' }}>{tmdb.tmdb_title}</strong>{' '}
                            <span className="tabular" style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', fontWeight: 500 }}>({tmdb.tmdb_year})</span>
                          </div>
                        ) : (
                          <span style={{ fontStyle: 'italic', color: 'var(--text-muted)' }}>{t('table.notEnriched')}</span>
                        )}
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                          <span className={`badge ${getProcessingStatusBadgeClass(processingStatus)}`}>
                            {processingStatus}
                          </span>
                          <span className={`badge ${getDownloadStatusBadgeClass(downloadStatus)}`}>
                            {downloadLabel}
                          </span>
                        </div>
                      </td>
                      <td className="tabular" style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>{formatDate(item.created_at, i18n.language)}</td>
                      <td className="tabular" style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>
                        {item.downloaded_at ? formatDate(item.downloaded_at, i18n.language) : '—'}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'flex', gap: '0.35rem', justifyContent: 'flex-end' }}>
                          <button
                            onClick={(e) => { e.stopPropagation(); onOpenOverride(item); }}
                            className="btn-primary"
                            style={{ padding: '0.35rem 0.75rem', fontSize: '0.75rem' }}
                            title={t('table.actions.correctTitle')}
                          >
                            {item.override_by ? t('table.actions.correct') : t('table.actions.associate')}
                          </button>
                          <button
                            onClick={(e) => { e.stopPropagation(); onResetPipeline(item.id, item.content_type); }}
                            className="btn-secondary"
                            style={{ padding: '0.35rem 0.75rem', fontSize: '0.75rem' }}
                            title={t('table.actions.resetTitle')}
                          >
                            {t('table.actions.reset')}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </React.Fragment>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
