import { useState, useEffect, useRef, FormEvent } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useTranslation } from 'react-i18next';
import { api } from '../services/api';
import { PlaylistItem, TMDBSearchResult } from '../types';
import { useApiErrorMessage } from '../hooks/useApiErrorMessage';
import { formatDate } from '../utils/date';
import { usePosterUrl } from '../hooks/usePosterUrl';
import { useBackToClose } from '../hooks/useBackToClose';

interface ManualOverrideDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  overrideItemData: PlaylistItem | null;
  onSuccess: (message: string) => void;
}

interface OverrideCandidate {
  item: PlaylistItem;
  preChecked: boolean;
  checked: boolean;
  preview: { season: number; episode: number; source: 'current' | 'detected' } | null;
}

function extractSeasonEpisode(tvgName: string): { season: number | null; episode: number | null } {
  const match = tvgName.match(/S(\d+)[\s-]*E(\d+)/i);
  if (!match) return { season: null, episode: null };
  return { season: parseInt(match[1], 10), episode: parseInt(match[2], 10) };
}

function cleanRawTitle(rawTitle: string): string {
  let cleaned = rawTitle;
  cleaned = cleaned.replace(/^[a-zA-Z]{2,4}\s*[:-]\s*/, '');
  cleaned = cleaned.replace(/\b(FHD|UHD|4K|1080p|720p|480p|HD|SD|MULTI|VF|VOSTFR|WEB|x264|H264|x265|HEVC|AAC|AC3)\b/ig, '');
  cleaned = cleaned.replace(/\bS\d+E\d+\b/ig, '');
  cleaned = cleaned.replace(/\bS\d+\b/ig, '');
  cleaned = cleaned.replace(/\bE\d+\b/ig, '');
  cleaned = cleaned.replace(/[()\-[\]]/g, ' ');
  cleaned = cleaned.trim().replace(/\s+/g, ' ');
  return cleaned;
}

export function ManualOverrideDialog({
  isOpen,
  onOpenChange,
  overrideItemData,
  onSuccess
}: ManualOverrideDialogProps) {
  const { t, i18n } = useTranslation('dialogs');
  const translateApiError = useApiErrorMessage();
  useBackToClose(isOpen, () => onOpenChange(false));
  const [overrideSearchQuery, setOverrideSearchQuery] = useState('');
  const [overrideMediaType, setOverrideMediaType] = useState<'movie' | 'tvshow'>('movie');
  const [overrideYear, setOverrideSearchYear] = useState('');
  const [overrideSeason, setOverrideSeason] = useState('');
  const [overrideEpisode, setOverrideEpisode] = useState('');
  const [overrideSearchResults, setOverrideSearchResults] = useState<TMDBSearchResult[]>([]);
  const [overrideSearchLoading, setOverrideSearchLoading] = useState(false);
  const [selectedResult, setSelectedResult] = useState<TMDBSearchResult | null>(null);
  const [isSubmittingOverride, setIsSubmittingOverride] = useState(false);
  const [overrideError, setOverrideError] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<OverrideCandidate[]>([]);
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number } | null>(null);
  const [batchFailures, setBatchFailures] = useState<Array<{ title: string; error: string }>>([]);
  const resultsRef = useRef<HTMLDivElement>(null);
  const currentMedia = overrideItemData ? (overrideItemData.tvshow ?? overrideItemData.movie) : undefined;
  const [currentPosterUrl, onCurrentPosterError] = usePosterUrl(currentMedia?.poster_path);

  useEffect(() => {
    if (!overrideItemData) return;
    const itemData = overrideItemData;

    void Promise.resolve().then(() => {
      const cleaned = cleanRawTitle(itemData.tvg_name);

      setOverrideSearchQuery(cleaned);

      const isTV = itemData.content_type === 'tvshows';
      setOverrideMediaType(isTV ? 'tvshow' : 'movie');

      // Extract Season & Episode
      const { season, episode } = extractSeasonEpisode(itemData.tvg_name);
      setOverrideSeason(season !== null ? season.toString() : '');
      setOverrideEpisode(episode !== null ? episode.toString() : '');

      const existingYear = isTV ? itemData.tvshow?.tmdb_year : itemData.movie?.tmdb_year;
      setOverrideSearchYear(existingYear ? existingYear.toString() : '');
      setSelectedResult(null);
      setOverrideError(null);
      setOverrideSearchResults([]);
      setCandidates([]);
      setBatchFailures([]);

      // Auto-trigger search immediately
      setOverrideSearchLoading(true);
      api.searchTMDB(cleaned, isTV ? 'tvshow' : 'movie', existingYear ? existingYear.toString() : undefined)
        .then(data => {
          setOverrideSearchResults(data);
        })
        .catch((err: unknown) => {
          setOverrideError(translateApiError(err));
        })
        .finally(() => {
          setOverrideSearchLoading(false);
        });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [overrideItemData]);

  const shouldFetchCandidates = !!(overrideItemData && overrideMediaType === 'tvshow' && selectedResult);

  // Clear stale candidates as soon as the fetch condition stops holding,
  // computed during render rather than in the effect below (which owns only
  // the actual network fetch).
  const [prevCandidatesFetchKey, setPrevCandidatesFetchKey] = useState({ overrideItemData, overrideMediaType, selectedResult });
  if (
    prevCandidatesFetchKey.overrideItemData !== overrideItemData
    || prevCandidatesFetchKey.overrideMediaType !== overrideMediaType
    || prevCandidatesFetchKey.selectedResult !== selectedResult
  ) {
    setPrevCandidatesFetchKey({ overrideItemData, overrideMediaType, selectedResult });
    if (!shouldFetchCandidates) {
      setCandidates([]);
    }
  }

  useEffect(() => {
    if (!shouldFetchCandidates || !overrideItemData) return;
    const itemData = overrideItemData;
    const openedCleaned = cleanRawTitle(itemData.tvg_name);
    // The selection can be undone, so a late answer must not repopulate the list.
    let cancelled = false;
    api.getPlaylist(1, 100, 'tvshows', undefined, undefined, openedCleaned)
      .then(data => {
        if (cancelled) return;
        const list: OverrideCandidate[] = data.data
          .filter(p => p.id !== itemData.id)
          .map(p => {
            const preChecked = cleanRawTitle(p.tvg_name) === openedCleaned;
            let preview: OverrideCandidate['preview'] = null;
            if (p.tvshow?.season != null && p.tvshow?.episode != null) {
              preview = { season: p.tvshow.season, episode: p.tvshow.episode, source: 'current' };
            } else {
              const detected = extractSeasonEpisode(p.tvg_name);
              if (detected.season !== null && detected.episode !== null) {
                preview = { season: detected.season, episode: detected.episode, source: 'detected' };
              }
            }
            return { item: p, preChecked, checked: preChecked, preview };
          });
        setCandidates(list);
      })
      .catch(() => {
        if (!cancelled) setCandidates([]);
      });
    return () => { cancelled = true; };
  }, [overrideItemData, overrideMediaType, selectedResult, shouldFetchCandidates]);

  // Picking a result collapses the list, which can leave the scroll position past it.
  useEffect(() => {
    if (selectedResult) resultsRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [selectedResult]);

  const toggleCandidate = (itemId: number) => {
    setCandidates(prev => prev.map(c => (c.item.id === itemId ? { ...c, checked: !c.checked } : c)));
  };

  const handleSearchTMDB = (queryOverride?: string, mediaTypeOverride?: 'movie' | 'tvshow', yearOverride?: string) => {
    const q = queryOverride !== undefined ? queryOverride : overrideSearchQuery;
    const mediaType = mediaTypeOverride !== undefined ? mediaTypeOverride : overrideMediaType;
    const year = yearOverride !== undefined ? yearOverride : overrideYear;

    if (!q.trim()) return;
    setOverrideSearchLoading(true);
    setOverrideError(null);
    setSelectedResult(null);

    api.searchTMDB(q, mediaType, year)
      .then(data => {
        setOverrideSearchResults(data);
      })
      .catch((err: unknown) => {
        setOverrideError(translateApiError(err));
      })
      .finally(() => {
        setOverrideSearchLoading(false);
      });
  };

  const handleSearchSubmit = (event: FormEvent) => {
    event.preventDefault();
    // Dismisses the on-screen keyboard so the results are visible.
    (document.activeElement as HTMLElement | null)?.blur();
    handleSearchTMDB();
  };

  const showAllResults = () => {
    // The selected row stays mounted; focus it before this button disappears.
    resultsRef.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
    setSelectedResult(null);
  };

  const handleForceOverride = async () => {
    if (!overrideItemData || !selectedResult) return;
    setIsSubmittingOverride(true);
    setOverrideError(null);
    setBatchFailures([]);

    const checkedCandidates = candidates.filter(c => c.checked);
    const targets = [
      {
        item: overrideItemData,
        season: overrideMediaType === 'tvshow' && overrideSeason ? parseInt(overrideSeason, 10) : null,
        episode: overrideMediaType === 'tvshow' && overrideEpisode ? parseInt(overrideEpisode, 10) : null,
      },
      ...checkedCandidates.map(c => ({ item: c.item, season: null, episode: null })),
    ];

    const total = targets.length;
    let successCount = 0;
    const failures: Array<{ title: string; error: string }> = [];

    for (let i = 0; i < targets.length; i++) {
      const target = targets[i];
      setBatchProgress({ current: i + 1, total });
      try {
        await api.forceOverride(target.item.id, {
          tmdb_id: selectedResult.id,
          type: overrideMediaType,
          season: target.season,
          episode: target.episode,
        });
        successCount++;
      } catch (err: unknown) {
        failures.push({ title: target.item.tvg_name, error: translateApiError(err) });
      }
    }

    setBatchProgress(null);
    setIsSubmittingOverride(false);

    if (failures.length === 0) {
      onSuccess(t('manualOverride.batchSuccessMessage', { count: successCount, total }));
      onOpenChange(false);
    } else {
      setBatchFailures(failures);
      setOverrideError(t('manualOverride.batchPartialFailureMessage', { count: successCount, total }));
      onSuccess(t('manualOverride.batchSuccessMessage', { count: successCount, total }));
    }
  };

  const visibleResults = selectedResult
    ? overrideSearchResults.filter(res => res.id === selectedResult.id)
    : overrideSearchResults;
  const batchTotal = 1 + candidates.filter(c => c.checked).length;

  return (
    <Dialog.Root open={isOpen} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content className="dialog-content override-dialog">
          <header className="override-header">
            <Dialog.Title className="dialog-title">{t('manualOverride.title')}</Dialog.Title>
          </header>

          <div className="override-body">
            <Dialog.Description className="dialog-description">{t('manualOverride.description')}</Dialog.Description>

            {overrideItemData && (
              <dl className="dialog-summary override-context">
                <dt>{t('manualOverride.rawTitleLabel')}</dt>
                <dd className="mono">{overrideItemData.tvg_name}</dd>
                <dt>{t('manualOverride.originalGroupLabel')}</dt>
                <dd>{overrideItemData.group_title}</dd>

                {currentMedia && (
                  <>
                    <dt className="override-context-heading">{t('manualOverride.currentMatchTitle')}</dt>
                    <dt>{t('manualOverride.currentTitleLabel')}</dt>
                    <dd className="override-current">
                      {currentPosterUrl && (
                        <img className="tmdb-poster" src={currentPosterUrl} alt="" referrerPolicy="no-referrer" onError={onCurrentPosterError} />
                      )}
                      <span>{currentMedia.tmdb_title}{currentMedia.tmdb_year ? ` (${currentMedia.tmdb_year})` : ''}</span>
                    </dd>
                    {overrideItemData.tvshow && overrideItemData.tvshow.season != null && overrideItemData.tvshow.episode != null && (
                      <>
                        <dt>{t('manualOverride.currentSeasonEpisodeLabel')}</dt>
                        <dd>S{overrideItemData.tvshow.season} E{overrideItemData.tvshow.episode}</dd>
                      </>
                    )}
                    {overrideItemData.override_by && (
                      <>
                        <dt>{t('manualOverride.overrideByLabel')}</dt>
                        <dd>{overrideItemData.override_by}</dd>
                      </>
                    )}
                    {overrideItemData.override_at && (
                      <>
                        <dt>{t('manualOverride.overrideAtLabel')}</dt>
                        <dd>{formatDate(overrideItemData.override_at, i18n.language)}</dd>
                      </>
                    )}
                  </>
                )}
              </dl>
            )}

            {/* What is being associated: media type, then year or season/episode */}
            <div className={`override-target${overrideMediaType === 'movie' ? ' override-target--movie' : ''}`}>
              <div className="form-field override-target-type">
                <span className="form-label">{t('manualOverride.targetTypeLabel')}</span>
                <div className="segmented segmented--fill">
                  <button
                    type="button"
                    aria-pressed={overrideMediaType === 'movie'}
                    data-state={overrideMediaType === 'movie' ? 'active' : 'inactive'}
                    onClick={() => { setOverrideMediaType('movie'); handleSearchTMDB(overrideSearchQuery, 'movie', overrideYear); }}
                    className="segmented-option"
                  >
                    {t('manualOverride.movie')}
                  </button>
                  <button
                    type="button"
                    aria-pressed={overrideMediaType === 'tvshow'}
                    data-state={overrideMediaType === 'tvshow' ? 'active' : 'inactive'}
                    onClick={() => { setOverrideMediaType('tvshow'); handleSearchTMDB(overrideSearchQuery, 'tvshow', overrideYear); }}
                    className="segmented-option"
                  >
                    {t('manualOverride.tvshow')}
                  </button>
                </div>
              </div>

              {overrideMediaType === 'movie' ? (
                <div className="form-field">
                  <label className="form-label" htmlFor="override-year">{t('manualOverride.yearLabel')}</label>
                  <input
                    id="override-year"
                    type="number"
                    inputMode="numeric"
                    placeholder={t('manualOverride.yearPlaceholder')}
                    value={overrideYear}
                    onChange={e => { setOverrideSearchYear(e.target.value); handleSearchTMDB(overrideSearchQuery, overrideMediaType, e.target.value); }}
                    className="custom-input"
                  />
                </div>
              ) : (
                <>
                  <div className="form-field">
                    <label className="form-label" htmlFor="override-season">{t('manualOverride.seasonLabel')}</label>
                    <input
                      id="override-season"
                      type="number"
                      inputMode="numeric"
                      placeholder={t('manualOverride.seasonPlaceholder')}
                      value={overrideSeason}
                      onChange={e => setOverrideSeason(e.target.value)}
                      className="custom-input"
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label" htmlFor="override-episode">{t('manualOverride.episodeLabel')}</label>
                    <input
                      id="override-episode"
                      type="number"
                      inputMode="numeric"
                      placeholder={t('manualOverride.episodePlaceholder')}
                      value={overrideEpisode}
                      onChange={e => setOverrideEpisode(e.target.value)}
                      className="custom-input"
                    />
                  </div>
                </>
              )}
            </div>

            <form className="override-search" role="search" onSubmit={handleSearchSubmit}>
              <input
                type="search"
                enterKeyHint="search"
                placeholder={t('manualOverride.searchPlaceholder')}
                aria-label={t('manualOverride.searchPlaceholder')}
                value={overrideSearchQuery}
                onChange={e => setOverrideSearchQuery(e.target.value)}
                className="custom-input"
              />
              <button type="submit" className="btn-primary" disabled={overrideSearchLoading}>
                {t('manualOverride.search')}
              </button>
            </form>

            <div className="tmdb-results" ref={resultsRef}>
              {overrideSearchLoading ? (
                <div className="tmdb-results-note">{t('manualOverride.searching')}</div>
              ) : overrideSearchResults.length === 0 ? (
                <div className="tmdb-results-note">{t('manualOverride.noResults')}</div>
              ) : (
                visibleResults.map(res => {
                  const isSelected = !!selectedResult && selectedResult.id === res.id;
                  return (
                    <button
                      key={res.id}
                      type="button"
                      aria-pressed={isSelected}
                      className={`tmdb-result${isSelected ? ' is-selected' : ''}`}
                      onClick={() => setSelectedResult(res)}
                    >
                      {res.poster_path ? (
                        <img src={`https://image.tmdb.org/t/p/w92${res.poster_path}`} alt="" className="tmdb-poster" />
                      ) : (
                        <span className="tmdb-poster tmdb-poster--empty">{t('manualOverride.noImage')}</span>
                      )}
                      <span className="tmdb-result-body">
                        <span className="tmdb-result-head">
                          <strong>{res.title}</strong>
                          {res.release_date && <span className="tabular">({res.release_date.substring(0, 4)})</span>}
                        </span>
                        <span className="tmdb-result-overview">{res.overview || t('manualOverride.noDescription')}</span>
                      </span>
                    </button>
                  );
                })
              )}
              {!overrideSearchLoading && selectedResult && overrideSearchResults.length > 1 && (
                <button type="button" className="btn-secondary override-show-all" onClick={showAllResults}>
                  {t('manualOverride.showAllResults', { total: overrideSearchResults.length })}
                </button>
              )}
            </div>

            {/* Bulk candidate list for TV shows */}
            {overrideMediaType === 'tvshow' && selectedResult && candidates.length > 0 && (
              <fieldset className="override-candidates">
                <legend className="form-label">{t('manualOverride.candidatesTitle')}</legend>
                {candidates.map(candidate => (
                  <label key={candidate.item.id} className="override-candidate">
                    <input
                      type="checkbox"
                      checked={candidate.checked}
                      onChange={() => toggleCandidate(candidate.item.id)}
                      aria-label={t('manualOverride.candidateCheckboxLabel', { title: candidate.item.tvg_name })}
                    />
                    <span className="override-candidate-body">
                      <span className="mono">{candidate.item.tvg_name}</span>
                      {candidate.preview && (
                        <span className="override-candidate-preview">
                          {t(
                            candidate.preview.source === 'current'
                              ? 'manualOverride.candidatePreviewCurrent'
                              : 'manualOverride.candidatePreviewDetected',
                            { season: candidate.preview.season, episode: candidate.preview.episode }
                          )}
                        </span>
                      )}
                    </span>
                  </label>
                ))}
              </fieldset>
            )}
          </div>

          <footer className="override-footer">
            {overrideError && (
              <div className="dialog-error" role="alert">
                {overrideError}
                {batchFailures.length > 0 && (
                  <ul className="dialog-error-list">
                    {batchFailures.map(failure => (
                      <li key={failure.title}>{failure.title}: {failure.error}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <div className="dialog-actions">
              <button disabled={isSubmittingOverride} onClick={() => { onOpenChange(false); }} className="btn-secondary">
                {t('cancel')}
              </button>
              <button disabled={isSubmittingOverride || !selectedResult} onClick={handleForceOverride} className="btn-primary">
                {batchProgress
                  ? t('manualOverride.batchProgress', { current: batchProgress.current, total: batchProgress.total })
                  : isSubmittingOverride
                  ? t('manualOverride.associating')
                  : selectedResult && batchTotal > 1
                  ? t('manualOverride.forceAssociationBatch', { total: batchTotal })
                  : t('manualOverride.forceAssociation')}
              </button>
            </div>
          </footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
