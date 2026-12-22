import React from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import { useTranslation } from 'react-i18next';
import { ChevronDown, Search } from 'lucide-react';
import { PlaylistItem, MediaGroupItem } from '../types';
import type { PlaylistDisplay } from '../hooks/usePlaylistDisplay';
import { PlaylistItemsTable } from './PlaylistItemsTable';
import { PlaylistGroupedView } from './PlaylistGroupedView';
import { Pagination } from './Pagination';
import { AlbumColumnsProbe } from './AlbumColumnsProbe';
import { fitPageSize } from '../utils/gridPageSize';
import { MediaOccurrenceDrawer } from './MediaOccurrenceDrawer';
import { SeriesPanel } from './SeriesPanel';
import { groupKey } from '../utils/playlistCards';
import { api } from '../services/api';

interface PlaylistTabProps {
  playlist: PlaylistItem[];
  playlistSearch: string;
  setPlaylistSearch: (search: string) => void;
  playlistSearchName: string;
  setPlaylistSearchName: (searchName: string) => void;
  playlistTMDBFilter: 'all' | 'yes' | 'no';
  setPlaylistTMDBFilter: (filter: 'all' | 'yes' | 'no') => void;
  playlistFilter: 'all' | 'movies' | 'tvshows';
  setPlaylistFilter: (filter: 'all' | 'movies' | 'tvshows') => void;
  playlistStateFilter: string;
  setPlaylistStateFilter: (state: string) => void;
  playlistTotal: number;
  playlistPage: number;
  setPlaylistPage: React.Dispatch<React.SetStateAction<number>>;
  playlistLimit: number;
  setPlaylistLimit: (limit: number) => void;
  playlistSort: string;
  playlistOrder: string;
  setPlaylistSort: (column: string) => void;
  setPlaylistSortOrder: (column: string, order: 'asc' | 'desc') => void;
  playlistLoading: boolean;
  onOpenOverride: (item: PlaylistItem, onSuccess?: () => void) => void;
  onResetPipeline: (id: number, contentType: string) => void;
  playlistView: 'items' | 'grouped';
  setPlaylistView: (view: 'items' | 'grouped') => void;
  playlistDisplay: PlaylistDisplay;
  setPlaylistDisplay: (display: PlaylistDisplay) => void;
  /** The album's column count, or 0 for the list display. */
  gridColumns?: number;
  onAlbumColumns?: (columns: number) => void;
  groups: MediaGroupItem[];
  groupsLoading: boolean;
  groupsTotal: number;
  groupsPage: number;
  setGroupsPage: React.Dispatch<React.SetStateAction<number>>;
  groupsLimit: number;
}

export function PlaylistTab({
  playlist,
  playlistSearch,
  setPlaylistSearch,
  playlistSearchName,
  setPlaylistSearchName,
  playlistTMDBFilter,
  setPlaylistTMDBFilter,
  playlistFilter,
  setPlaylistFilter,
  playlistStateFilter,
  setPlaylistStateFilter,
  playlistTotal,
  playlistPage,
  setPlaylistPage,
  playlistLimit,
  setPlaylistLimit,
  playlistSort,
  playlistOrder,
  setPlaylistSort,
  setPlaylistSortOrder,
  playlistLoading,
  onOpenOverride,
  onResetPipeline,
  playlistView,
  setPlaylistView,
  playlistDisplay,
  setPlaylistDisplay,
  gridColumns = 0,
  onAlbumColumns = () => {},
  groups,
  groupsLoading,
  groupsTotal,
  groupsPage,
  setGroupsPage,
  groupsLimit,
}: PlaylistTabProps) {
  const { t } = useTranslation('playlist');
  const [selectedItem, setSelectedItem] = React.useState<PlaylistItem | null>(null);
  const [advancedFiltersOpen, setAdvancedFiltersOpen] = React.useState(false);
  const [seriesPanel, setSeriesPanel] = React.useState<{ group: MediaGroupItem; title: string } | null>(null);
  const [backToSeries, setBackToSeries] = React.useState<{ group: MediaGroupItem; title: string } | null>(null);
  const [panelTrigger, setPanelTrigger] = React.useState<HTMLElement | null>(null);

  const isBySeries = playlistView === 'grouped';
  const sortPreset = playlistSort === 'created_at' && playlistOrder === 'desc'
    ? 'recent'
    : playlistSort === 'tvg_name' && playlistOrder === 'asc' ? 'az' : 'custom';

  const handleSortPreset = (preset: string) => {
    if (preset === 'recent') setPlaylistSortOrder('created_at', 'desc');
    else if (preset === 'az') setPlaylistSortOrder('tvg_name', 'asc');
  };

  const handleOpenSeries = (group: MediaGroupItem, title: string, trigger: HTMLElement) => {
    setPanelTrigger(trigger);
    setBackToSeries(null);
    setSeriesPanel({ group, title });
  };

  const handleOpenEpisode = (item: PlaylistItem) => {
    setBackToSeries(seriesPanel);
    setSeriesPanel(null);
    setSelectedItem(item);
  };

  const handleBackToSeries = () => {
    setSelectedItem(null);
    setSeriesPanel(backToSeries);
    setBackToSeries(null);
  };

  const handleDrawerOpenOverride = (item: PlaylistItem) => {
    onOpenOverride(item, () => {
      api.getItem(item.id).then(setSelectedItem).catch(() => {});
    });
  };

  const activeAdvancedFilterCount = [
    playlistSearchName,
    playlistSearch,
    playlistTMDBFilter !== 'all',
    playlistStateFilter !== 'all',
  ].filter(Boolean).length;

  return (
    <Tabs.Content value="playlist" className="tab-panel">
      <div className="playlist-controls">
        <div className="playlist-controls-top">
          <label className="search-field">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              aria-label={t('controls.searchLabel')}
              placeholder={t('controls.searchPlaceholder')}
              value={playlistSearchName}
              onChange={e => { setPlaylistSearchName(e.target.value); setPlaylistPage(1); }}
            />
          </label>

          <div className="playlist-view">
            <div className="control-group">
              <span className="sr-only" id="playlist-display-label">{t('controls.display.label')}</span>
              <div className="segmented" role="radiogroup" aria-labelledby="playlist-display-label">
                {(['list', 'album'] as const).map(value => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={playlistDisplay === value}
                    className="segmented-option"
                    data-state={playlistDisplay === value ? 'active' : 'inactive'}
                    onClick={() => setPlaylistDisplay(value)}
                  >
                    {t(`controls.display.${value}`)}
                  </button>
                ))}
              </div>
            </div>

            <div className="control-group">
              <span className="sr-only" id="playlist-titles-label">{t('controls.titles.label')}</span>
              <div className="segmented" role="radiogroup" aria-labelledby="playlist-titles-label">
                {([['items', 'loose'], ['grouped', 'bySeries']] as const).map(([value, key]) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={playlistView === value}
                    className="segmented-option"
                    data-state={playlistView === value ? 'active' : 'inactive'}
                    onClick={() => setPlaylistView(value)}
                  >
                    {t(`controls.titles.${key}`)}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="playlist-filters">
          <div className="form-field">
            <label className="control-label" htmlFor="playlist-type">{t('controls.typeLabel')}</label>
            <select
              id="playlist-type"
              className="custom-select"
              value={playlistFilter}
              onChange={e => { setPlaylistFilter(e.target.value as 'all' | 'movies' | 'tvshows'); setPlaylistPage(1); }}
            >
              <option value="all">{t('contentFilter.all')}</option>
              <option value="movies">{t('contentFilter.movies')}</option>
              <option value="tvshows">{t('contentFilter.tvshows')}</option>
            </select>
          </div>

          <div className="form-field">
            <label className="control-label" htmlFor="playlist-state">{t('controls.stateLabel')}</label>
            <select
              id="playlist-state"
              className="custom-select"
              value={playlistStateFilter}
              onChange={e => { setPlaylistStateFilter(e.target.value); setPlaylistPage(1); }}
            >
              <option value="all">{t('stateFilter.all')}</option>
              <option value="processed">{t('stateFilter.processed')}</option>
              <option value="pending">{t('stateFilter.pending')}</option>
              <option value="downloading">{t('stateFilter.downloading')}</option>
              <option value="organizing">{t('stateFilter.organizing')}</option>
              <option value="downloaded">{t('stateFilter.downloaded')}</option>
              <option value="failed">{t('stateFilter.failed')}</option>
            </select>
          </div>

          <div className="form-field">
            <label className="control-label" htmlFor="playlist-sort">{t('controls.sort.label')}</label>
            <select
              id="playlist-sort"
              className="custom-select"
              value={isBySeries ? 'recent' : sortPreset}
              disabled={isBySeries}
              aria-describedby={isBySeries ? 'playlist-sort-hint' : undefined}
              onChange={e => handleSortPreset(e.target.value)}
            >
              <option value="recent">{t('controls.sort.recent')}</option>
              <option value="az">{t('controls.sort.az')}</option>
              {sortPreset === 'custom' && !isBySeries && (
                <option value="custom" disabled>{t('controls.sort.custom')}</option>
              )}
            </select>
          </div>

          <button
            type="button"
            className="advanced-filters-toggle"
            onClick={() => setAdvancedFiltersOpen(open => !open)}
            aria-expanded={advancedFiltersOpen}
          >
            <span className="advanced-filters-toggle-label">
              {t('controls.moreFilters')}
              {activeAdvancedFilterCount > 0 && (
                <span className="advanced-filters-count-badge" title={t('advancedFilters.activeCount', { count: activeAdvancedFilterCount })}>
                  {activeAdvancedFilterCount}
                </span>
              )}
            </span>
            <ChevronDown size={16} aria-hidden="true" className={`advanced-filters-chevron${advancedFiltersOpen ? ' is-open' : ''}`} />
          </button>

          {isBySeries && (
            <p id="playlist-sort-hint" className="control-hint">{t('controls.sort.lockedBySeries')}</p>
          )}
        </div>

        {advancedFiltersOpen && (
          <div className="advanced-filters-grid">
            <div className="form-field">
              <label className="control-label" htmlFor="playlist-group-search">{t('fields.groupCategory')}</label>
              <input
                id="playlist-group-search"
                type="text"
                placeholder={t('search.byGroupPlaceholder')}
                value={playlistSearch}
                onChange={e => { setPlaylistSearch(e.target.value); setPlaylistPage(1); }}
                className="custom-input"
              />
            </div>
            <div className="form-field">
              <label className="control-label" htmlFor="playlist-tmdb">{t('fields.tmdbEnrichment')}</label>
              <select
                id="playlist-tmdb"
                value={playlistTMDBFilter}
                onChange={e => { setPlaylistTMDBFilter(e.target.value as 'all' | 'yes' | 'no'); setPlaylistPage(1); }}
                className="custom-select"
              >
                <option value="all">{t('tmdbFilter.all')}</option>
                <option value="yes">{t('tmdbFilter.yes')}</option>
                <option value="no">{t('tmdbFilter.no')}</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {playlistDisplay === 'album' && <AlbumColumnsProbe onColumns={onAlbumColumns} />}

      {playlistView === 'items' ? (
        <>
          <PlaylistItemsTable
            items={playlist}
            loading={playlistLoading}
            display={playlistDisplay}
            onRowClick={setSelectedItem}
            onOpenOverride={onOpenOverride}
            onResetPipeline={onResetPipeline}
            sort={playlistSort}
            order={playlistOrder}
            onSort={setPlaylistSort}
          />
          <Pagination
            total={playlistTotal}
            page={playlistPage}
            setPage={setPlaylistPage}
            limit={playlistLimit}
            setLimit={setPlaylistLimit}
            limitOptions={[10, 50, 100]}
            pageSizeFor={option => fitPageSize(option, gridColumns)}
          />
        </>
      ) : (
        <PlaylistGroupedView
          groups={groups}
          groupsLoading={groupsLoading}
          groupsTotal={groupsTotal}
          groupsPage={groupsPage}
          setGroupsPage={setGroupsPage}
          groupsLimit={groupsLimit}
          display={playlistDisplay}
          onOpenOverride={onOpenOverride}
          onResetPipeline={onResetPipeline}
          onRowClick={setSelectedItem}
          onOpenSeries={handleOpenSeries}
          selectedSeriesKey={seriesPanel ? groupKey(seriesPanel.group) : null}
        />
      )}

      <SeriesPanel
        group={seriesPanel?.group ?? null}
        title={seriesPanel?.title ?? ''}
        onClose={() => setSeriesPanel(null)}
        onOpenItem={handleOpenEpisode}
        returnFocusTo={panelTrigger}
      />

      <MediaOccurrenceDrawer
        item={selectedItem}
        onOpenChange={(open) => { if (!open) { setSelectedItem(null); setBackToSeries(null); } }}
        onOpenOverride={handleDrawerOpenOverride}
        backLabel={backToSeries ? t('seriesPanel.backToSeries') : undefined}
        onBack={backToSeries ? handleBackToSeries : undefined}
      />
    </Tabs.Content>
  );
}
