import { ArrowLeft, ChevronRight } from 'lucide-react';
import React from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import * as Dialog from '@radix-ui/react-dialog';
import { useTranslation } from 'react-i18next';
import { RadarrMovieListItem, SonarrSeriesListItem, RadarrMovieMatchesResponse, SonarrSeriesEpisodesResponse, SonarrSeriesEpisodeItem, OccurrenceResponse, PlaylistItem, RadarrSonarrStats, MatchStatusFilter, SuiviFilter, FileFilter, FileState } from '../types';
import { useIsMobile } from '../hooks/useMediaQuery';
import { useRadarrSonarrView } from '../hooks/useRadarrSonarrView';
import { seriesPosterLookupUrl } from '../hooks/usePosterUrl';
import { getProcessingStatus, getDownloadStatus, getProcessingStatusBadgeClass, getDownloadStatusBadgeClass } from '../utils/pipelineState';
import { padNumber, seriesBadgeClass } from '../utils/arrStatus';
import { seasonRangeLabel } from '../utils/playlistCards';
import { Pagination } from './Pagination';
import { MediaOccurrenceDrawer, MediaOccurrenceDrawerBody } from './MediaOccurrenceDrawer';
import { TitleHero } from './TitleHero';
import { ArrFilterBar } from './ArrFilterBar';
import { ArrSummaryPanel } from './ArrSummaryPanel';
import { ArrListHeader, MovieRow, SeriesRow } from './ArrRows';
import { FichierChip, HeroArrBadges, SuiviChip } from './ArrChips';
import { api, ApiError } from '../services/api';
import radarrIcon from '../assets/icons/radarr.svg';
import sonarrIcon from '../assets/icons/sonarr.svg';
import { useBackToClose } from '../hooks/useBackToClose';

interface RadarrSonarrTabProps {
  filmsItems: RadarrMovieListItem[];
  filmsLoading: boolean;
  filmsError: string | null;
  filmsTotal: number;
  filmsPage: number;
  setFilmsPage: React.Dispatch<React.SetStateAction<number>>;
  filmsLimit: number;
  fetchFilms: () => void;
  filmsSearch: string;
  setFilmsSearch: (value: string) => void;
  filmsFilter: MatchStatusFilter;
  setFilmsFilter: (value: MatchStatusFilter) => void;
  filmsStatus: SuiviFilter;
  setFilmsStatus: (value: SuiviFilter) => void;
  filmsFile: FileFilter;
  setFilmsFile: (value: FileFilter) => void;
  setFilmsMissing: () => void;
  resetFilmsFilters: () => void;

  seriesItems: SonarrSeriesListItem[];
  seriesLoading: boolean;
  seriesError: string | null;
  seriesTotal: number;
  seriesPage: number;
  setSeriesPage: React.Dispatch<React.SetStateAction<number>>;
  seriesLimit: number;
  fetchSeries: () => void;
  refreshSeries: () => void;
  seriesSearch: string;
  setSeriesSearch: (value: string) => void;
  seriesFilter: MatchStatusFilter;
  setSeriesFilter: (value: MatchStatusFilter) => void;
  seriesStatus: SuiviFilter;
  setSeriesStatus: (value: SuiviFilter) => void;
  seriesFile: FileFilter;
  setSeriesFile: (value: FileFilter) => void;
  setSeriesMissing: () => void;
  resetSeriesFilters: () => void;

  stats: RadarrSonarrStats | null;
  statsLoading: boolean;
  statsError: string | null;
  fetchStats: () => void;

  onOpenOverride?: (item: PlaylistItem, onSuccess?: () => void) => void;
}


const SEARCH_DEBOUNCE_MS = 300;

const MISSING_FILMS_FILE: FileState[] = ['none'];
const MISSING_SERIES_FILE: FileState[] = ['partial', 'none'];

// The "Manquants" preset is active when the selections equal its own: only
// Surveillé, and exactly the preset's Fichier values.
function isMissingPreset(status: SuiviFilter, file: FileFilter, presetFile: FileState[]): boolean {
  return status.size === 1 && status.has('monitored')
    && file.size === presetFile.length && presetFile.every(v => file.has(v));
}

// The default view is: any match status, Surveillé only, no Fichier selection.
function isDefaultFilters(matchStatus: MatchStatusFilter, status: SuiviFilter, file: FileFilter): boolean {
  return matchStatus === '' && status.size === 1 && status.has('monitored') && file.size === 0;
}

export function RadarrSonarrTab({
  filmsItems, filmsLoading, filmsError, filmsTotal, filmsPage, setFilmsPage, filmsLimit, fetchFilms,
  filmsSearch, setFilmsSearch, filmsFilter, setFilmsFilter, filmsStatus, setFilmsStatus, filmsFile, setFilmsFile, setFilmsMissing, resetFilmsFilters,
  seriesItems, seriesLoading, seriesError, seriesTotal, seriesPage, setSeriesPage, seriesLimit, fetchSeries, refreshSeries,
  seriesSearch, setSeriesSearch, seriesFilter, setSeriesFilter, seriesStatus, setSeriesStatus, seriesFile, setSeriesFile, setSeriesMissing, resetSeriesFilters,
  stats, statsLoading, statsError, fetchStats,
  onOpenOverride,
}: RadarrSonarrTabProps) {
  const { t } = useTranslation('radarrSonarr');
  const { t: tCommon } = useTranslation('common');
  const { t: tPlaylist } = useTranslation('playlist');
  const isMobile = useIsMobile();

  const suiviOptions: { value: 'monitored' | 'unmonitored'; label: string }[] = [
    { value: 'monitored', label: t('suivi.monitored') },
    { value: 'unmonitored', label: t('suivi.unmonitored') },
  ];
  const filmsFileOptions: { value: FileState; label: string }[] = [
    { value: 'downloaded', label: t('fichier.downloaded') },
    { value: 'none', label: t('fichier.none') },
  ];
  const seriesFileOptions: { value: FileState; label: string }[] = [
    { value: 'downloaded', label: t('fichier.downloaded') },
    { value: 'partial', label: t('fichier.partial') },
    { value: 'none', label: t('fichier.none') },
  ];

  const { activeSubTab, setActiveSubTab } = useRadarrSonarrView();

  const [filmsSearchInput, setFilmsSearchInput] = React.useState(filmsSearch);
  const [seriesSearchInput, setSeriesSearchInput] = React.useState(seriesSearch);

  React.useEffect(() => {
    const handle = setTimeout(() => setFilmsSearch(filmsSearchInput), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filmsSearchInput]);

  React.useEffect(() => {
    const handle = setTimeout(() => setSeriesSearch(seriesSearchInput), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seriesSearchInput]);

  const [selectedMovie, setSelectedMovie] = React.useState<RadarrMovieListItem | null>(null);
  const [selectedSeries, setSelectedSeries] = React.useState<SonarrSeriesListItem | null>(null);
  const [movieDetail, setMovieDetail] = React.useState<RadarrMovieMatchesResponse | null>(null);
  const [seriesDetail, setSeriesDetail] = React.useState<SonarrSeriesEpisodesResponse | null>(null);
  const [detailLoading, setDetailLoading] = React.useState(false);
  const [detailError, setDetailError] = React.useState<string | null>(null);
  const [expandedSeason, setExpandedSeason] = React.useState<number | null>(null);
  const [expandedEpisode, setExpandedEpisode] = React.useState<number | null>(null);
  const [detailItem, setDetailItem] = React.useState<PlaylistItem | null>(null);
  const [drawerView, setDrawerView] = React.useState<'occurrences' | 'detail'>('occurrences');

  React.useEffect(() => {
    if (!selectedMovie) return;
    void Promise.resolve().then(() => {
      setDetailLoading(true);
      setDetailError(null);
      setMovieDetail(null);
      api.getRadarrMovieMatches(selectedMovie.radarr_id)
        .then(setMovieDetail)
        .catch(err => setDetailError(err instanceof ApiError ? err.code : 'generic'))
        .finally(() => setDetailLoading(false));
    });
  }, [selectedMovie]);

  React.useEffect(() => {
    if (!selectedSeries) return;
    void Promise.resolve().then(() => {
      setDetailLoading(true);
      setDetailError(null);
      setSeriesDetail(null);
      api.getSonarrSeriesEpisodes(selectedSeries.sonarr_id)
        .then(setSeriesDetail)
        .catch(err => setDetailError(err instanceof ApiError ? err.code : 'generic'))
        .finally(() => setDetailLoading(false));
    });
  }, [selectedSeries]);

  const openMovie = (item: RadarrMovieListItem) => {
    setSelectedSeries(null);
    setSelectedMovie(item);
    setExpandedSeason(null);
    setExpandedEpisode(null);
    setDetailItem(null);
    setDrawerView('occurrences');
  };
  const openSeries = (item: SonarrSeriesListItem) => {
    setSelectedMovie(null);
    setSelectedSeries(item);
    setExpandedSeason(null);
    setExpandedEpisode(null);
    setDetailItem(null);
    setDrawerView('occurrences');
  };
  const closeDrawer = () => {
    setSelectedMovie(null);
    setSelectedSeries(null);
    setMovieDetail(null);
    setSeriesDetail(null);
    setExpandedSeason(null);
    setExpandedEpisode(null);
    setDetailItem(null);
    setDrawerView('occurrences');
  };

  const seasonGroups = React.useMemo(() => {
    if (!seriesDetail) return [];
    const bySeason = new Map<number, SonarrSeriesEpisodeItem[]>();
    for (const ep of seriesDetail.episodes) {
      const list = bySeason.get(ep.season);
      if (list) list.push(ep);
      else bySeason.set(ep.season, [ep]);
    }
    return Array.from(bySeason.entries())
      .sort(([a], [b]) => a - b)
      .map(([season, episodes]) => {
        const sortedEpisodes = [...episodes].sort((a, b) => a.episode - b.episode);
        const matchedCount = sortedEpisodes.filter(ep => ep.matched).length;
        return { season, matchedCount, totalCount: sortedEpisodes.length, episodes: sortedEpisodes };
      });
  }, [seriesDetail]);

  // The seasons of the monitored episodes, sorted like their groups.
  const heroSeasons = seasonRangeLabel(seasonGroups[0]?.season, seasonGroups[seasonGroups.length - 1]?.season);

  // Whether Radarr/Sonarr has no file for the occurrence open in the details.
  const detailFileMissing = !!detailItem && (
    selectedMovie
      ? selectedMovie.file_state === 'none'
      : !!seriesDetail?.episodes.some(ep => ep.file_state === 'none' && ep.occurrences.some(occ => occ.id === detailItem.id))
  );

  const handleOccurrenceClick = (occurrenceId: number) => {
    api.getItem(occurrenceId)
      .then(resolved => {
        setDetailItem(resolved);
        if (isMobile) setDrawerView('detail');
      })
      .catch(err => console.error('Failed to load occurrence detail', err));
  };

  const handleBackToOccurrences = () => {
    setDrawerView('occurrences');
    setDetailItem(null);
  };

  // Back steps the way it came: details, then occurrences, then the list.
  useBackToClose(!!selectedMovie || !!selectedSeries, closeDrawer);
  useBackToClose(isMobile && drawerView === 'detail', handleBackToOccurrences);

  const handleDrawerOpenOverride = (item: PlaylistItem) => {
    onOpenOverride?.(item, () => {
      api.getItem(item.id).then(setDetailItem).catch(() => {});
    });
  };

  const occurrenceBadges = (occ: OccurrenceResponse) => (
    <>
      <span className={`badge ${getProcessingStatusBadgeClass(getProcessingStatus(occ.state))}`}>{getProcessingStatus(occ.state)}</span>
      <span className={`badge ${getDownloadStatusBadgeClass(getDownloadStatus(occ.state))}`}>{getDownloadStatus(occ.state) === 'not_downloaded' ? tPlaylist('pipelineStatus.notDownloaded') : getDownloadStatus(occ.state)}</span>
    </>
  );

  // Phone only: the files of one episode are rows under it, not cards like it.
  const renderEpisodeOccurrences = (occurrences: OccurrenceResponse[]) => (
    <ul className="mobile-episode-list">
      {occurrences.map(occ => (
        <li key={occ.id}>
          <button type="button" className="mobile-episode-row" onClick={() => handleOccurrenceClick(occ.id)}>
            <span className="mobile-episode-label">{occ.resolution || t('drawer.unknownResolution')}</span>
            <span className="arr-episode-chips">{occurrenceBadges(occ)}</span>
          </button>
        </li>
      ))}
    </ul>
  );

  const renderOccurrences = (occurrences: OccurrenceResponse[]) => {
    if (isMobile) {
      return (
        <div>
          {occurrences.map(occ => (
            <div key={occ.id} className="mobile-list-card" onClick={() => handleOccurrenceClick(occ.id)}>
              <div className="mobile-list-card-main">
                <span className="mobile-list-card-title">{occ.resolution || t('drawer.unknownResolution')}</span>
              </div>
              <div className="row-inline row-inline--fixed">
                {occurrenceBadges(occ)}
              </div>
            </div>
          ))}
        </div>
      );
    }
    return (
      <div className="table-flush table-frame">
        <table className="custom-table">
          <thead>
            <tr>
              <th>{t('drawer.occurrenceResolution')}</th>
              <th>{tPlaylist('drawer.processingStatus')}</th>
              <th>{tPlaylist('drawer.downloadStatus')}</th>
            </tr>
          </thead>
          <tbody>
            {occurrences.map(occ => (
              <tr key={occ.id} className="clickable-row" onClick={() => handleOccurrenceClick(occ.id)}>
                <td>{occ.resolution || t('drawer.unknownResolution')}</td>
                <td><span className={`badge ${getProcessingStatusBadgeClass(getProcessingStatus(occ.state))}`}>{getProcessingStatus(occ.state)}</span></td>
                <td><span className={`badge ${getDownloadStatusBadgeClass(getDownloadStatus(occ.state))}`}>{getDownloadStatus(occ.state) === 'not_downloaded' ? tPlaylist('pipelineStatus.notDownloaded') : getDownloadStatus(occ.state)}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  const filmsEmptyMessage = filmsSearch ? t('films.noResults') : t('films.empty');
  const seriesEmptyMessage = seriesSearch ? t('series.noResults') : t('series.empty');

  const openRadarr = (unmatchedOnly: boolean) => {
    if (unmatchedOnly) {
      resetFilmsFilters();
      setFilmsFilter('no_match');
    }
    setActiveSubTab('radarr');
  };
  const openSonarr = (unmatchedOnly: boolean) => {
    if (unmatchedOnly) {
      resetSeriesFilters();
      setSeriesFilter('no_match');
    }
    setActiveSubTab('sonarr');
  };

  const renderListState = (error: string | null, retry: () => void, loading: boolean, empty: boolean, loadingText: string, emptyText: string) => {
    if (error) {
      return (
        <div className="arr-state arr-state--error" role="alert">
          <div>{tCommon(`errors.${error}`, { defaultValue: tCommon('errors.generic') })}</div>
          <button type="button" onClick={retry} className="btn-secondary">{t('retry')}</button>
        </div>
      );
    }
    if (loading && empty) return <div className="arr-state">{loadingText}</div>;
    if (empty) return <div className="arr-state">{emptyText}</div>;
    return null;
  };

  return (
    <Tabs.Content value="radarr-sonarr" className="arr-suite">
      <Tabs.Root value={activeSubTab} onValueChange={(value) => setActiveSubTab(value as 'resume' | 'radarr' | 'sonarr')}>
        <div className="arr-header">
          <div>
            <h2 className="arr-title">{t('title')}</h2>
            <p className="arr-subtitle">{t('subtitle')}</p>
          </div>
          <Tabs.List className="segmented" aria-label={t('title')}>
            <Tabs.Trigger value="resume" className="segmented-option">{t('subTabs.resume')}</Tabs.Trigger>
            <Tabs.Trigger value="radarr" className="segmented-option">{t('subTabs.radarr')}</Tabs.Trigger>
            <Tabs.Trigger value="sonarr" className="segmented-option">{t('subTabs.sonarr')}</Tabs.Trigger>
          </Tabs.List>
        </div>

        {/* Résumé */}
        <Tabs.Content value="resume">
          <section className="arr-summary">
            <ArrSummaryPanel
              service="radarr"
              icon={radarrIcon}
              heading={t('resume.radarrHeading')}
              monitored={stats ? stats.radarr_monitored : undefined}
              matched={stats ? stats.radarr_matched : undefined}
              serviceError={stats?.radarr_error}
              statsError={statsError}
              loading={statsLoading}
              onOpen={openRadarr}
              onRetry={fetchStats}
            />
            <ArrSummaryPanel
              service="sonarr"
              icon={sonarrIcon}
              heading={t('resume.sonarrHeading')}
              monitored={stats ? stats.sonarr_monitored : undefined}
              matched={stats ? stats.sonarr_matched : undefined}
              serviceError={stats?.sonarr_error}
              statsError={statsError}
              loading={statsLoading}
              onOpen={openSonarr}
              onRetry={fetchStats}
            />
          </section>
        </Tabs.Content>

        {/* Radarr */}
        <Tabs.Content value="radarr">
          <section>
            <ArrFilterBar
              service="radarr"
              searchPlaceholder={t('films.searchPlaceholder')}
              searchValue={filmsSearchInput}
              onSearchChange={setFilmsSearchInput}
              refreshLabel={t('films.refresh')}
              onRefresh={fetchFilms}
              matchStatus={filmsFilter}
              onMatchStatusChange={setFilmsFilter}
              suivi={filmsStatus}
              onSuiviChange={setFilmsStatus}
              suiviOptions={suiviOptions}
              file={filmsFile}
              onFileChange={setFilmsFile}
              fileOptions={filmsFileOptions}
              missingActive={isMissingPreset(filmsStatus, filmsFile, MISSING_FILMS_FILE)}
              onMissing={setFilmsMissing}
              isDefault={isDefaultFilters(filmsFilter, filmsStatus, filmsFile)}
              onReset={resetFilmsFilters}
            />

            {renderListState(filmsError, fetchFilms, filmsLoading, filmsItems.length === 0, t('films.loading'), filmsEmptyMessage) ?? (
              <div className="arr-list">
                <ArrListHeader playlistLabel={t('films.table.status')} />
                <ul>
                  {filmsItems.map(item => <MovieRow key={item.radarr_id} item={item} onOpen={() => openMovie(item)} />)}
                </ul>
              </div>
            )}

            {!filmsError && (
              <Pagination total={filmsTotal} page={filmsPage} setPage={setFilmsPage} limit={filmsLimit} />
            )}
          </section>
        </Tabs.Content>

        {/* Sonarr */}
        <Tabs.Content value="sonarr">
          <section>
            <ArrFilterBar
              service="sonarr"
              searchPlaceholder={t('series.searchPlaceholder')}
              searchValue={seriesSearchInput}
              onSearchChange={setSeriesSearchInput}
              refreshLabel={t('series.refresh')}
              onRefresh={refreshSeries}
              matchStatus={seriesFilter}
              onMatchStatusChange={setSeriesFilter}
              suivi={seriesStatus}
              onSuiviChange={setSeriesStatus}
              suiviOptions={suiviOptions}
              file={seriesFile}
              onFileChange={setSeriesFile}
              fileOptions={seriesFileOptions}
              missingActive={isMissingPreset(seriesStatus, seriesFile, MISSING_SERIES_FILE)}
              onMissing={setSeriesMissing}
              isDefault={isDefaultFilters(seriesFilter, seriesStatus, seriesFile)}
              onReset={resetSeriesFilters}
            />

            {renderListState(seriesError, fetchSeries, seriesLoading, seriesItems.length === 0, t('series.loading'), seriesEmptyMessage) ?? (
              <div className="arr-list">
                <ArrListHeader playlistLabel={t('series.table.status')} />
                <ul>
                  {seriesItems.map(item => <SeriesRow key={item.sonarr_id} item={item} onOpen={() => openSeries(item)} />)}
                </ul>
              </div>
            )}

            {!seriesError && (
              <Pagination total={seriesTotal} page={seriesPage} setPage={setSeriesPage} limit={seriesLimit} />
            )}
          </section>
        </Tabs.Content>
      </Tabs.Root>

      {/* Sidepanel de Détails (Film ou Série) */}
      <Dialog.Root open={!!selectedMovie || !!selectedSeries} onOpenChange={(open) => !open && closeDrawer()}>
        <Dialog.Portal>
          <Dialog.Overlay className="drawer-overlay" />
          <Dialog.Content
            className="drawer-content"
            onInteractOutside={(e) => {
              if ((e.target as HTMLElement)?.closest?.('.drawer-content--secondary')) {
                e.preventDefault();
              }
            }}
          >
            <div className="dl-drawer-head">
              <Dialog.Title className="dl-drawer-title">
                {isMobile && drawerView === 'detail'
                  ? tPlaylist('drawer.title')
                  : (selectedMovie ? t('drawer.movieTitle') : t('drawer.seriesTitle'))}
              </Dialog.Title>
              <div className="row-inline">
                {isMobile && drawerView === 'detail' && (
                  <button type="button" className="btn-secondary dl-drawer-close" onClick={handleBackToOccurrences}>
                    <ArrowLeft size={14} aria-hidden="true" />
                    {t('drawer.backToOccurrences')}
                  </button>
                )}
                <Dialog.Close className="btn-secondary dl-drawer-close">{t('drawer.close')}</Dialog.Close>
              </div>
            </div>
            <Dialog.Description className="sr-only">{t('drawer.description')}</Dialog.Description>

            {isMobile && drawerView === 'detail' && detailItem ? (
              <MediaOccurrenceDrawerBody key={detailItem.id} item={detailItem} onOpenOverride={handleDrawerOpenOverride} arrFileMissing={detailFileMissing} />
            ) : (
              <>
                {detailLoading && (
                  <div className="arr-state">{t('drawer.loading')}</div>
                )}

                {detailError && (
                  <div className="arr-state arr-state--error" role="alert">{t('drawer.loadFailed')}</div>
                )}

                {!detailLoading && !detailError && selectedMovie && movieDetail && (
                  <div className="dl-section dl-section--spaced">
                    <TitleHero
                      title={selectedMovie.title}
                      posterPath={movieDetail.movie?.poster_path || selectedMovie.poster_path}
                      item={movieDetail.movie && { id: movieDetail.occurrences[0]?.id, content_type: 'movies', movie: movieDetail.movie }}
                    >
                      {selectedMovie.year ? <span className="tabular">{selectedMovie.year}</span> : null}
                      <HeroArrBadges monitored={selectedMovie.monitored} state={selectedMovie.file_state} />
                    </TitleHero>

                    {!movieDetail.matched ? (
                      <div className="arr-state occ-empty">
                        {t('drawer.noMatch')}
                      </div>
                    ) : (
                      <div className="dl-section">
                        <h3 className="drawer-section-title">{t('drawer.occurrencesSection')}</h3>
                        {movieDetail.occurrences.length === 0 ? (
                          <div className="dl-note">{t('drawer.noOccurrences')}</div>
                        ) : renderOccurrences(movieDetail.occurrences)}
                      </div>
                    )}
                  </div>
                )}

                {!detailLoading && !detailError && selectedSeries && seriesDetail && (
                  <div className="dl-section dl-section--spaced">
                    <TitleHero
                      title={selectedSeries.title}
                      posterPath={seriesDetail.tvshow?.poster_path || selectedSeries.poster_path}
                      posterFallbackUrl={seriesPosterLookupUrl(selectedSeries.tvdb_id)}
                      item={seriesDetail.tvshow && {
                        id: seriesDetail.episodes.flatMap(ep => ep.occurrences)[0]?.id,
                        content_type: 'tvshows',
                        tvshow: seriesDetail.tvshow,
                      }}
                    >
                      {selectedSeries.year ? <span className="tabular">{selectedSeries.year}</span> : null}
                      {heroSeasons && <span className="tabular">{heroSeasons}</span>}
                      {selectedSeries.episode_count > 0 && (
                        <span className="tabular">
                          {tPlaylist('titlePanel.downloadedCount', { done: selectedSeries.episode_file_count, total: selectedSeries.episode_count })}
                        </span>
                      )}
                      <HeroArrBadges monitored={selectedSeries.monitored} state={selectedSeries.file_state} />
                    </TitleHero>

                    <div className="dl-section">
                      <h3 className="drawer-section-title">{t('drawer.episodesSection')}</h3>
                      {seasonGroups.length === 0 ? (
                        <div className="dl-note">{t('series.empty')}</div>
                      ) : (
                        <div className="tree-list">
                          {seasonGroups.map(group => {
                            const isSeasonExpanded = expandedSeason === group.season;
                            return (
                              <div key={group.season} className="tree-group">
                                <div
                                  className={`clickable-row tree-season${isSeasonExpanded ? ' clickable-row--active' : ''}`}
                                  onClick={() => {
                                    setExpandedSeason(isSeasonExpanded ? null : group.season);
                                    setExpandedEpisode(null);
                                  }}
                                >
                                  <span className="tree-label">
                                    <ChevronRight size={14} className={`tree-caret${isSeasonExpanded ? ' is-open' : ''}`} aria-hidden="true" />
                                    <span>{t('drawer.season', { season: group.season })}</span>
                                  </span>
                                  <span className={`badge ${seriesBadgeClass(group.matchedCount, group.totalCount)}`}>
                                    {t('series.ratio', { matched: group.matchedCount, monitored: group.totalCount })}
                                  </span>
                                </div>
                                {isSeasonExpanded && (
                                  isMobile ? (
                                    <ul className="arr-episodes">
                                      {group.episodes.map(ep => {
                                        const isEpExpanded = expandedEpisode === ep.episode;
                                        return (
                                          <li key={ep.episode} className={`arr-episode${isEpExpanded ? ' is-open' : ''}`}>
                                            <button
                                              type="button"
                                              className="arr-episode-row"
                                              aria-expanded={isEpExpanded}
                                              onClick={() => setExpandedEpisode(isEpExpanded ? null : ep.episode)}
                                            >
                                              <span className="tree-label">
                                                <ChevronRight size={14} className={`tree-caret${isEpExpanded ? ' is-open' : ''}`} aria-hidden="true" />
                                                <span className="tabular">{t('drawer.episode', { season: padNumber(ep.season), episode: padNumber(ep.episode) })}</span>
                                              </span>
                                              <span className="arr-episode-chips">
                                                <SuiviChip monitored={ep.monitored} />
                                                <FichierChip state={ep.file_state} monitored={ep.monitored} />
                                                <span className={`badge ${ep.matched ? 'badge-success' : 'badge-pending'}`}>
                                                  {ep.matched ? t('drawer.episodeMatched') : t('drawer.episodeUnmatched')}
                                                </span>
                                              </span>
                                            </button>
                                            {isEpExpanded && (
                                              <div className="mobile-episodes">
                                                {ep.occurrences.length === 0 ? (
                                                  <div className="mobile-episodes-note">
                                                    {t('drawer.episodeNoOccurrences')}
                                                  </div>
                                                ) : renderEpisodeOccurrences(ep.occurrences)}
                                              </div>
                                            )}
                                          </li>
                                        );
                                      })}
                                    </ul>
                                  ) : (
                                    <table className="custom-table tree-table">
                                      <thead>
                                        <tr>
                                          <th></th>
                                          <th>{t('drawer.suivi')}</th>
                                          <th>{t('drawer.fichier')}</th>
                                          <th>{t('drawer.occurrenceState')}</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {group.episodes.map(ep => {
                                          const isEpExpanded = expandedEpisode === ep.episode;
                                          return (
                                            <React.Fragment key={ep.episode}>
                                              <tr
                                                className={`clickable-row${isEpExpanded ? ' clickable-row--active' : ''}`}
                                                onClick={() => setExpandedEpisode(isEpExpanded ? null : ep.episode)}
                                              >
                                                <td className="tree-label">
                                                  <ChevronRight size={14} className={`tree-caret${isEpExpanded ? ' is-open' : ''}`} aria-hidden="true" />
                                                  <span>{t('drawer.episode', { season: padNumber(ep.season), episode: padNumber(ep.episode) })}</span>
                                                </td>
                                                <td><SuiviChip monitored={ep.monitored} /></td>
                                                <td><FichierChip state={ep.file_state} monitored={ep.monitored} /></td>
                                                <td>
                                                  <span className={`badge ${ep.matched ? 'badge-success' : 'badge-pending'}`}>
                                                    {ep.matched ? t('drawer.episodeMatched') : t('drawer.episodeUnmatched')}
                                                  </span>
                                                </td>
                                              </tr>
                                              {isEpExpanded && (
                                                <tr>
                                                  <td colSpan={4} className="tree-cell">
                                                    {ep.occurrences.length === 0 ? (
                                                      <div className="dl-note tree-note">
                                                        {t('drawer.episodeNoOccurrences')}
                                                      </div>
                                                    ) : (
                                                      <div className="tree-body tree-body--ruled">
                                                        {renderOccurrences(ep.occurrences)}
                                                      </div>
                                                    )}
                                                  </td>
                                                </tr>
                                              )}
                                            </React.Fragment>
                                          );
                                        })}
                                      </tbody>
                                    </table>
                                  )
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {!isMobile && (
        <MediaOccurrenceDrawer
          item={detailItem}
          onOpenChange={(open) => !open && setDetailItem(null)}
          contentClassName="drawer-content--secondary"
          withOverlay={false}
          modal={false}
          onOpenOverride={handleDrawerOpenOverride}
          arrFileMissing={detailFileMissing}
        />
      )}
    </Tabs.Content>
  );
}
