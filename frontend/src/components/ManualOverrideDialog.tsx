import { useState, useEffect } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useTranslation } from 'react-i18next';
import { api } from '../services/api';
import { PlaylistItem, TMDBSearchResult } from '../types';
import { useApiErrorMessage } from '../hooks/useApiErrorMessage';
import { formatDate } from '../utils/date';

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
    api.getPlaylist(1, 100, 'tvshows', undefined, undefined, openedCleaned)
      .then(data => {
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
        setCandidates([]);
      });
  }, [overrideItemData, overrideMediaType, selectedResult, shouldFetchCandidates]);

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

  const currentMedia = overrideItemData ? (overrideItemData.tvshow ?? overrideItemData.movie) : undefined;

  return (
    <Dialog.Root open={isOpen} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content className="dialog-content override-dialog">
          <Dialog.Title className="dialog-title">{t('manualOverride.title')}</Dialog.Title>
          <Dialog.Description className="dialog-description">{t('manualOverride.description')}</Dialog.Description>

          {overrideItemData && (
            <div className="dialog-summary">
              <div><strong>{t('manualOverride.rawTitleLabel')}</strong> <span className="mono">{overrideItemData.tvg_name}</span></div>
              <div><strong>{t('manualOverride.originalGroupLabel')}</strong> <span className="dialog-muted">{overrideItemData.group_title}</span></div>
            </div>
          )}

          {overrideItemData && currentMedia && (
            <div className="dialog-summary">
              <span className="form-label">{t('manualOverride.currentMatchTitle')}</span>
              <div>
                <strong>{t('manualOverride.currentTitleLabel')}</strong>{' '}
                <span className="dialog-muted">
                  {currentMedia.tmdb_title}{currentMedia.tmdb_year ? ` (${currentMedia.tmdb_year})` : ''}
                </span>
              </div>
              {overrideItemData.tvshow && overrideItemData.tvshow.season != null && overrideItemData.tvshow.episode != null && (
                <div>
                  <strong>{t('manualOverride.currentSeasonEpisodeLabel')}</strong>{' '}
                  <span className="dialog-muted">S{overrideItemData.tvshow.season} E{overrideItemData.tvshow.episode}</span>
                </div>
              )}
              {overrideItemData.override_by && (
                <div>
                  <strong>{t('manualOverride.overrideByLabel')}</strong>{' '}
                  <span className="dialog-muted">{overrideItemData.override_by}</span>
                </div>
              )}
              {overrideItemData.override_at && (
                <div>
                  <strong>{t('manualOverride.overrideAtLabel')}</strong>{' '}
                  <span className="dialog-muted">{formatDate(overrideItemData.override_at, i18n.language)}</span>
                </div>
              )}
            </div>
          )}

          {/* MediaType Select & Year */}
          <div className="form-row">
            <div className="form-field">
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

            {overrideMediaType === 'movie' && (
              <div className="form-field form-field--year">
                <label className="form-label" htmlFor="override-year">{t('manualOverride.yearLabel')}</label>
                <input
                  id="override-year"
                  type="number"
                  placeholder={t('manualOverride.yearPlaceholder')}
                  value={overrideYear}
                  onChange={e => { setOverrideSearchYear(e.target.value); handleSearchTMDB(overrideSearchQuery, overrideMediaType, e.target.value); }}
                  className="custom-input"
                />
              </div>
            )}
          </div>

          {/* Search Input */}
          <div className="override-search">
            <input
              type="text"
              placeholder={t('manualOverride.searchPlaceholder')}
              aria-label={t('manualOverride.searchPlaceholder')}
              value={overrideSearchQuery}
              onChange={e => setOverrideSearchQuery(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') handleSearchTMDB(); }}
              className="custom-input"
            />
            <button type="button" onClick={() => handleSearchTMDB()} className="btn-primary" disabled={overrideSearchLoading}>
              {t('manualOverride.search')}
            </button>
          </div>

          {/* Search Results Area */}
          <div className="tmdb-results">
            {overrideSearchLoading ? (
              <div className="tmdb-results-note">{t('manualOverride.searching')}</div>
            ) : overrideSearchResults.length === 0 ? (
              <div className="tmdb-results-note">{t('manualOverride.noResults')}</div>
            ) : (
              overrideSearchResults.map(res => {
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
                      <img src={`https://image.tmdb.org/t/p/w92${res.poster_path}`} alt={res.title} className="tmdb-poster" />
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
          </div>

          {/* Optional Episode Fields for Series */}
          {overrideMediaType === 'tvshow' && (
            <div className="dialog-summary form-row">
              <div className="form-field">
                <label className="form-label" htmlFor="override-season">{t('manualOverride.seasonLabel')}</label>
                <input
                  id="override-season"
                  type="number"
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
                  placeholder={t('manualOverride.episodePlaceholder')}
                  value={overrideEpisode}
                  onChange={e => setOverrideEpisode(e.target.value)}
                  className="custom-input"
                />
              </div>
            </div>
          )}

          {/* Bulk candidate list for TV shows */}
          {overrideMediaType === 'tvshow' && selectedResult && candidates.length > 0 && (
            <div className="dialog-summary override-candidates">
              <span className="form-label">{t('manualOverride.candidatesTitle')}</span>
              {candidates.map(candidate => (
                <label key={candidate.item.id} className="override-candidate">
                  <input
                    type="checkbox"
                    checked={candidate.checked}
                    onChange={() => toggleCandidate(candidate.item.id)}
                    aria-label={t('manualOverride.candidateCheckboxLabel', { title: candidate.item.tvg_name })}
                  />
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
                </label>
              ))}
            </div>
          )}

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

          {/* Actions */}
          <div className="dialog-actions">
            <button disabled={isSubmittingOverride} onClick={() => { onOpenChange(false); }} className="btn-secondary">
              {t('cancel')}
            </button>
            <button disabled={isSubmittingOverride || !selectedResult} onClick={handleForceOverride} className="btn-primary">
              {batchProgress
                ? t('manualOverride.batchProgress', { current: batchProgress.current, total: batchProgress.total })
                : isSubmittingOverride
                ? t('manualOverride.associating')
                : t('manualOverride.forceAssociation')}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
