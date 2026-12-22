import React from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import { useTranslation } from 'react-i18next';
import { PlaylistItem, MediaGroupItem } from '../types';
import type { PlaylistDisplay } from '../hooks/usePlaylistDisplay';
import { PlaylistFilterBar } from './PlaylistFilterBar';
import { PlaylistItemsTable } from './PlaylistItemsTable';
import { PlaylistGroupedView } from './PlaylistGroupedView';
import { Pagination } from './Pagination';
import { AlbumColumnsProbe } from './AlbumColumnsProbe';
import { fitPageSize } from '../utils/gridPageSize';
import { MediaOccurrenceDrawer } from './MediaOccurrenceDrawer';
import { TitlePanel } from './TitlePanel';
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
  const [titlePanel, setTitlePanel] = React.useState<{ group: MediaGroupItem; title: string } | null>(null);
  const [panelTrigger, setPanelTrigger] = React.useState<HTMLElement | null>(null);

  const handleOpenTitle = (group: MediaGroupItem, title: string, trigger: HTMLElement) => {
    setPanelTrigger(trigger);
    setTitlePanel({ group, title });
  };

  const handleDrawerOpenOverride = (item: PlaylistItem) => {
    onOpenOverride(item, () => {
      api.getItem(item.id).then(setSelectedItem).catch(() => {});
    });
  };

  return (
    <Tabs.Content value="playlist" className="playlist-page">
      <header className="arr-header">
        <div>
          <h2 className="arr-title">{t('heading')}</h2>
          <p className="arr-subtitle">{t('subtitle')}</p>
        </div>
      </header>

      <PlaylistFilterBar
        searchName={playlistSearchName}
        onSearchNameChange={value => { setPlaylistSearchName(value); setPlaylistPage(1); }}
        group={playlistSearch}
        onGroupChange={value => { setPlaylistSearch(value); setPlaylistPage(1); }}
        type={playlistFilter}
        onTypeChange={value => { setPlaylistFilter(value); setPlaylistPage(1); }}
        state={playlistStateFilter}
        onStateChange={value => { setPlaylistStateFilter(value); setPlaylistPage(1); }}
        tmdb={playlistTMDBFilter}
        onTMDBChange={value => { setPlaylistTMDBFilter(value); setPlaylistPage(1); }}
        sort={playlistSort}
        order={playlistOrder}
        onSortChange={setPlaylistSortOrder}
        view={playlistView}
        onViewChange={setPlaylistView}
        display={playlistDisplay}
        onDisplayChange={setPlaylistDisplay}
      />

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
          onOpenTitle={handleOpenTitle}
          selectedKey={titlePanel ? groupKey(titlePanel.group) : null}
        />
      )}

      <TitlePanel
        group={titlePanel?.group ?? null}
        title={titlePanel?.title ?? ''}
        onClose={() => setTitlePanel(null)}
        onOpenOverride={onOpenOverride}
        returnFocusTo={panelTrigger}
      />

      <MediaOccurrenceDrawer
        item={selectedItem}
        onOpenChange={(open) => { if (!open) setSelectedItem(null); }}
        onOpenOverride={handleDrawerOpenOverride}
      />
    </Tabs.Content>
  );
}
