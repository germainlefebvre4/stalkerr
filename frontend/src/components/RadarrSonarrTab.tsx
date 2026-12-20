import React from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import * as Dialog from '@radix-ui/react-dialog';
import { useTranslation } from 'react-i18next';
import { RadarrMovieListItem, SonarrSeriesListItem, RadarrMovieMatchesResponse, SonarrSeriesEpisodesResponse, SonarrSeriesEpisodeItem, OccurrenceResponse, PlaylistItem, RadarrSonarrStats, MatchStatusFilter, SuiviFilter, FileFilter, FileState } from '../types';
import { useIsMobile } from '../hooks/useMediaQuery';
import { useRadarrSonarrView } from '../hooks/useRadarrSonarrView';
import { getProcessingStatus, getDownloadStatus, getProcessingStatusBadgeClass, getDownloadStatusBadgeClass } from '../utils/pipelineState';
import { padNumber, seriesBadgeClass } from '../utils/arrStatus';
import { inkIndex } from '../utils/playlistCards';
import { Pagination } from './Pagination';
import { MediaOccurrenceDrawer, MediaOccurrenceDrawerBody } from './MediaOccurrenceDrawer';
import { ArrFilterBar } from './ArrFilterBar';
import { ArrSummaryPanel } from './ArrSummaryPanel';
import { ArrListHeader, MovieRow, SeriesRow } from './ArrRows';
import { FichierChip, SuiviChip } from './ArrChips';
import { api, ApiError } from '../services/api';
import radarrIcon from '../assets/icons/radarr.svg';
import sonarrIcon from '../assets/icons/sonarr.svg';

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

function renderHero(title: string, year: number) {
  return (
    <div className="arr-hero" data-ink={inkIndex(title)}>
      <h3>{title}</h3>
      <span className="tabular">{year}</span>
    </div>
  );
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

  const handleDrawerOpenOverride = (item: PlaylistItem) => {
    onOpenOverride?.(item, () => {
      api.getItem(item.id).then(setDetailItem).catch(() => {});
    });
  };

  const renderOccurrences = (occurrences: OccurrenceResponse[]) => {
    if (isMobile) {
      return (
        <div>
          {occurrences.map(occ => (
            <div key={occ.id} className="mobile-list-card" onClick={() => handleOccurrenceClick(occ.id)}>
              <div className="mobile-list-card-main">
                <span className="mobile-list-card-title">{occ.resolution || t('drawer.unknownResolution')}</span>
              </div>
              <div style={{ display: 'flex', gap: '0.4rem', flexShrink: 0 }}>
                <span className={`badge ${getProcessingStatusBadgeClass(getProcessingStatus(occ.state))}`}>{getProcessingStatus(occ.state)}</span>
                <span className={`badge ${getDownloadStatusBadgeClass(getDownloadStatus(occ.state))}`}>{getDownloadStatus(occ.state) === 'not_downloaded' ? tPlaylist('pipelineStatus.notDownloaded') : getDownloadStatus(occ.state)}</span>
              </div>
            </div>
          ))}
        </div>
      );
    }
    return (
      <div className="table-flush" style={{ overflowX: 'auto', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)' }}>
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
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '1rem' }}>
              <Dialog.Title style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--primary-slate)', margin: 0 }}>
                {isMobile && drawerView === 'detail'
                  ? tPlaylist('drawer.title')
                  : (selectedMovie ? t('drawer.movieTitle') : t('drawer.seriesTitle'))}
              </Dialog.Title>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                {isMobile && drawerView === 'detail' && (
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ padding: '0.25rem 0.6rem', fontSize: '0.8rem', borderRadius: 'var(--radius-sm)' }}
                    onClick={handleBackToOccurrences}
                  >
                    {t('drawer.backToOccurrences')}
                  </button>
                )}
                <Dialog.Close className="btn-secondary" style={{ padding: '0.25rem 0.6rem', fontSize: '0.8rem', borderRadius: 'var(--radius-sm)' }}>
                  {t('drawer.close')}
                </Dialog.Close>
              </div>
            </div>
            <Dialog.Description style={{ display: 'none' }}>{t('drawer.description')}</Dialog.Description>

            {isMobile && drawerView === 'detail' && detailItem ? (
              <MediaOccurrenceDrawerBody key={detailItem.id} item={detailItem} onOpenOverride={handleDrawerOpenOverride} />
            ) : (
              <>
                {detailLoading && (
                  <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>{t('drawer.loading')}</div>
                )}

                {detailError && (
                  <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--status-failed-text)' }}>{t('drawer.loadFailed')}</div>
                )}

                {!detailLoading && !detailError && selectedMovie && movieDetail && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                      {renderHero(selectedMovie.title, selectedMovie.year)}
                      <div className="arr-hero-chips">
                        <SuiviChip monitored={selectedMovie.monitored} />
                        <FichierChip state={selectedMovie.file_state} monitored={selectedMovie.monitored} />
                      </div>
                    </div>

                    {!movieDetail.matched ? (
                      <div style={{ backgroundColor: 'var(--bg-app)', border: '1px dashed var(--border-color)', borderRadius: 'var(--radius-md)', padding: '1rem', textAlign: 'center', color: 'var(--text-muted)', fontStyle: 'italic', fontSize: '0.85rem' }}>
                        {t('drawer.noMatch')}
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                        <h3 className="drawer-section-title">{t('drawer.occurrencesSection')}</h3>
                        {movieDetail.occurrences.length === 0 ? (
                          <div style={{ color: 'var(--text-muted)', fontStyle: 'italic', fontSize: '0.85rem' }}>{t('drawer.noOccurrences')}</div>
                        ) : renderOccurrences(movieDetail.occurrences)}
                      </div>
                    )}
                  </div>
                )}

                {!detailLoading && !detailError && selectedSeries && seriesDetail && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                      {renderHero(selectedSeries.title, selectedSeries.year)}
                      <div className="arr-hero-chips">
                        <SuiviChip monitored={selectedSeries.monitored} />
                        <FichierChip state={selectedSeries.file_state} monitored={selectedSeries.monitored} counts={{ files: selectedSeries.episode_file_count, aired: selectedSeries.episode_count }} />
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                      <h3 className="drawer-section-title">{t('drawer.episodesSection')}</h3>
                      {seasonGroups.length === 0 ? (
                        <div style={{ color: 'var(--text-muted)', fontStyle: 'italic', fontSize: '0.85rem' }}>{t('series.empty')}</div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                          {seasonGroups.map(group => {
                            const isSeasonExpanded = expandedSeason === group.season;
                            return (
                              <div key={group.season} style={{ border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', overflow: 'hidden' }}>
                                <div
                                  className={`clickable-row${isSeasonExpanded ? ' clickable-row--active' : ''}`}
                                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.85rem 1.25rem' }}
                                  onClick={() => {
                                    setExpandedSeason(isSeasonExpanded ? null : group.season);
                                    setExpandedEpisode(null);
                                  }}
                                >
                                  <span style={{ fontWeight: 700, color: 'var(--primary-slate)' }}>
                                    <span style={{ marginRight: '0.5rem', display: 'inline-block', transform: isSeasonExpanded ? 'rotate(90deg)' : 'none' }}>▸</span>
                                    <span>{t('drawer.season', { season: group.season })}</span>
                                  </span>
                                  <span className={`badge ${seriesBadgeClass(group.matchedCount, group.totalCount)}`}>
                                    {t('series.ratio', { matched: group.matchedCount, monitored: group.totalCount })}
                                  </span>
                                </div>
                                {isSeasonExpanded && (
                                  isMobile ? (
                                    <div style={{ padding: '0.75rem', backgroundColor: 'var(--bg-app)', borderTop: '1px solid var(--border-color)' }}>
                                      {group.episodes.map(ep => {
                                        const isEpExpanded = expandedEpisode === ep.episode;
                                        return (
                                          <React.Fragment key={ep.episode}>
                                            <div
                                              className={`mobile-list-card${isEpExpanded ? ' clickable-row--active' : ''}`}
                                              onClick={() => setExpandedEpisode(isEpExpanded ? null : ep.episode)}
                                            >
                                              <div className="mobile-list-card-main">
                                                <span className="mobile-list-card-title">
                                                  <span style={{ marginRight: '0.4rem', display: 'inline-block', transform: isEpExpanded ? 'rotate(90deg)' : 'none' }}>▸</span>
                                                  <span>{t('drawer.episode', { season: padNumber(ep.season), episode: padNumber(ep.episode) })}</span>
                                                </span>
                                              </div>
                                              <div style={{ display: 'flex', gap: '0.4rem', flexShrink: 0 }}>
                                                <SuiviChip monitored={ep.monitored} />
                                                <FichierChip state={ep.file_state} monitored={ep.monitored} />
                                                <span className={`badge ${ep.matched ? 'badge-success' : 'badge-pending'}`}>
                                                  {ep.matched ? t('drawer.episodeMatched') : t('drawer.episodeUnmatched')}
                                                </span>
                                              </div>
                                            </div>
                                            {isEpExpanded && (
                                              <div style={{ marginBottom: '0.75rem', padding: '0.5rem', backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)' }}>
                                                {ep.occurrences.length === 0 ? (
                                                  <div style={{ padding: '0.5rem', color: 'var(--text-muted)', fontStyle: 'italic', fontSize: '0.85rem' }}>
                                                    {t('drawer.episodeNoOccurrences')}
                                                  </div>
                                                ) : renderOccurrences(ep.occurrences)}
                                              </div>
                                            )}
                                          </React.Fragment>
                                        );
                                      })}
                                    </div>
                                  ) : (
                                    <table className="custom-table" style={{ borderTop: '1px solid var(--border-color)' }}>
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
                                                <td style={{ fontWeight: 600 }}>
                                                  <span style={{ marginRight: '0.5rem', display: 'inline-block', transform: isEpExpanded ? 'rotate(90deg)' : 'none' }}>▸</span>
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
                                                  <td colSpan={4} style={{ padding: 0 }}>
                                                    {ep.occurrences.length === 0 ? (
                                                      <div style={{ padding: '0.75rem 1.25rem', color: 'var(--text-muted)', fontStyle: 'italic', fontSize: '0.85rem', backgroundColor: 'var(--bg-app)' }}>
                                                        {t('drawer.episodeNoOccurrences')}
                                                      </div>
                                                    ) : (
                                                      <div style={{ padding: '1rem 1.25rem', backgroundColor: 'var(--bg-app)', borderTop: '1px solid var(--border-color)', borderBottom: '1px solid var(--border-color)' }}>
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
        />
      )}
    </Tabs.Content>
  );
}
