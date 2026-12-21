import { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useTranslation } from 'react-i18next';
import { DownloadEnriched, DuplicateCandidate, KeepDuplicateResponse, ResolveDuplicateOccurrence } from '../types';
import { formatDate } from '../utils/date';
import { errorTitle, errorTypeLabel, getErrorReasons } from '../utils/errorReasons';
import { inkIndex } from '../utils/playlistCards';
import { api } from '../services/api';

interface ErrorsSidepanelProps {
  item: DownloadEnriched | null;
  onOpenChange: (open: boolean) => void;
  /** Called when the panel closes after a keep-one run, so the list can refresh. */
  onChanged?: () => void;
}

type KeepStep = 'idle' | 'loading' | 'picking' | 'confirming' | 'running' | 'done';

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i++;
  }
  return `${value.toFixed(1)} ${units[i]}`;
}

function getStatusChip(item: DownloadEnriched, t: (key: string, options?: Record<string, unknown>) => string): { label: string; badgeClass: string } {
  switch (item.status) {
    case 'completed':
      return { label: t('status.completed'), badgeClass: 'badge-success' };
    case 'downloading':
      return { label: t('status.downloading'), badgeClass: 'badge-progress' };
    case 'failed':
      return { label: item.retry_count > 0 ? t('status.failedWithRetry', { count: item.retry_count }) : t('status.failed'), badgeClass: 'badge-failed' };
    case 'retrying':
      return { label: t('status.retrying'), badgeClass: 'badge-pending' };
    default:
      return { label: t('status.pending'), badgeClass: 'badge-pending' };
  }
}

export function ErrorsSidepanel({ item, onOpenChange, onChanged }: ErrorsSidepanelProps) {
  const { t, i18n } = useTranslation('errors');

  const [resolving, setResolving] = useState(false);
  const [resolveOutcome, setResolveOutcome] = useState<ResolveDuplicateOccurrence[] | null>(null);
  const [resolveError, setResolveError] = useState<string | null>(null);

  const [keepStep, setKeepStep] = useState<KeepStep>('idle');
  const [candidates, setCandidates] = useState<DuplicateCandidate[]>([]);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [keepResult, setKeepResult] = useState<KeepDuplicateResponse | null>(null);
  const [keepError, setKeepError] = useState<string | null>(null);
  const [keepRan, setKeepRan] = useState(false);

  // Reset the resolve-action state when a different item is opened, following
  // React's "adjusting state when a prop changes" pattern (setState during
  // render, not in an effect) rather than an effect that would run after the
  // stale outcome has already painted once.
  const [lastItemId, setLastItemId] = useState(item?.id);
  if (item?.id !== lastItemId) {
    setLastItemId(item?.id);
    setResolveOutcome(null);
    setResolveError(null);
    setResolving(false);
    setKeepStep('idle');
    setCandidates([]);
    setSelectedPath(null);
    setKeepResult(null);
    setKeepError(null);
    setKeepRan(false);
  }

  const reasons = item ? getErrorReasons(item, t) : [];
  const hasYearReason = reasons.some(r => r.key === 'missing_year' || r.key === 'year_mismatch');
  const isDuplicate = reasons.some(r => r.key === 'duplicate_download');
  const title = item ? errorTitle(item) : '';
  const status = item ? getStatusChip(item, t) : null;

  const handleResolveDuplicate = () => {
    if (!item) return;
    setResolving(true);
    setResolveError(null);
    api.resolveDuplicateDownload(item.id)
      .then(res => setResolveOutcome(res.occurrences))
      .catch(() => setResolveError(t('duplicate.resolveError')))
      .finally(() => setResolving(false));
  };

  const handleOpenChange = (open: boolean) => {
    if (!open && keepRan) {
      setKeepRan(false);
      onChanged?.();
    }
    onOpenChange(open);
  };

  const handleOpenKeepPicker = () => {
    if (!item) return;
    setKeepStep('loading');
    setKeepError(null);
    api.getDuplicateCandidates(item.id)
      .then(res => {
        setCandidates(res.candidates);
        setSelectedPath(res.candidates.find(c => c.suggested && c.exists)?.download_path ?? null);
        setKeepStep('picking');
      })
      .catch(() => {
        setKeepError(t('duplicate.keepLoadError'));
        setKeepStep('idle');
      });
  };

  const selectedCandidate = candidates.find(c => c.download_path === selectedPath) ?? null;
  const deletedCandidates = candidates.filter(c => c.exists && c.download_path !== selectedPath);

  const handleConfirmKeep = () => {
    if (!selectedCandidate) return;
    setKeepStep('running');
    setKeepError(null);
    api.keepDuplicateDownload(selectedCandidate.download_info_ids[0])
      .then(res => {
        setKeepRan(true);
        setKeepResult(res);
        setKeepStep('done');
      })
      .catch(() => {
        setKeepRan(true); // a partial run may have changed data
        setKeepError(t('duplicate.keepError'));
        setKeepStep('confirming');
      });
  };

  const keepOutcomeLabel = (outcome: string) => {
    switch (outcome) {
      case 'kept': return t('duplicate.outcomeKept');
      case 'deleted': return t('duplicate.outcomeDeleted');
      default: return t('duplicate.outcomeCancelledFileMissing');
    }
  };

  const refreshLabel = (refresh: KeepDuplicateResponse['refresh']) => {
    switch (refresh) {
      case 'requested': return t('duplicate.refreshRequested');
      case 'not_found_in_library': return t('duplicate.refreshNotFound');
      default: return t('duplicate.refreshNotRefreshed');
    }
  };

  return (
    <Dialog.Root open={!!item} onOpenChange={handleOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="drawer-overlay" />
        <Dialog.Content className="drawer-content">
          <div className="dl-drawer-head">
            <Dialog.Title className="dl-drawer-title">{t('drawer.title')}</Dialog.Title>
            <Dialog.Close className="btn-secondary dl-drawer-close">{t('drawer.close')}</Dialog.Close>
          </div>

          <Dialog.Description className="sr-only">{t('drawer.description')}</Dialog.Description>

          {item && status && (
            <div className="dl-drawer-body">
              <div className="arr-hero" data-ink={inkIndex(title)}>
                <h3>{title}</h3>
                <span className="dl-hero-meta">
                  {item.content?.year ? <span className="tabular">{item.content.year}</span> : null}
                  <span>{errorTypeLabel(item, t)}</span>
                  {item.content?.season != null && item.content?.episode != null && (
                    <span>{t('season', { season: item.content.season, episode: item.content.episode })}</span>
                  )}
                </span>
              </div>

              {/* Diagnostic leads: this tab is diagnostic-first. */}
              <section className="dl-section">
                <h3 className="drawer-section-title">{t('drawer.diagnosticSection')}</h3>
                <div className="dl-chips">
                  {reasons.map(reason => (
                    <span key={reason.key} className="badge badge--dot badge-failed">{reason.label}</span>
                  ))}
                </div>
                {(hasYearReason || reasons.some(r => r.key === 'unknown_format')) && (
                  <dl className="dl-facts">
                    {hasYearReason && (
                      <>
                        <div><dt>{t('year.detectedLabel')}</dt><dd className="tabular">{item.file_info?.detected_year ?? t('year.unknown')}</dd></div>
                        <div><dt>{t('year.expectedLabel')}</dt><dd className="tabular">{item.content?.year ?? t('year.unknown')}</dd></div>
                      </>
                    )}
                    {reasons.some(r => r.key === 'unknown_format') && (
                      <div><dt>{t('table.headers.extension')}</dt><dd className="tabular">{item.file_info?.extension || t('unknownExtension')}</dd></div>
                    )}
                  </dl>
                )}
              </section>

              {isDuplicate && item.duplicate_siblings && (
                <section className="dl-section">
                  <h3 className="drawer-section-title">{t('duplicate.siblingsTitle')}</h3>
                  {item.duplicate_siblings.map(sibling => (
                    <div key={sibling.download_info_id} className="dl-path">
                      <div className="dl-path-folder err-wrap">{sibling.download_path}</div>
                      {sibling.completed_at && (
                        <div className="dl-path-file">{t('completedAt', { date: formatDate(sibling.completed_at, i18n.language) })}</div>
                      )}
                    </div>
                  ))}

                  <div className="dl-actions">
                    <button onClick={handleResolveDuplicate} disabled={resolving} className="btn-secondary">
                      {resolving ? t('duplicate.resolveInProgress') : t('duplicate.resolveAction')}
                    </button>
                    {keepStep === 'idle' && (
                      <button onClick={handleOpenKeepPicker} className="btn-danger">{t('duplicate.keepAction')}</button>
                    )}
                  </div>
                  {keepStep === 'loading' && <div className="dl-note">{t('duplicate.keepLoading')}</div>}

                  {keepError && <div className="arr-panel-error" role="alert">{keepError}</div>}
                  {resolveError && <div className="arr-panel-error" role="alert">{resolveError}</div>}

                  {keepStep === 'picking' && (
                    <div className="keep-picker">
                      <div className="filter-caption">{t('duplicate.keepPickerTitle')}</div>
                      {candidates.map(cand => (
                        <label key={cand.download_path} className={`keep-card${cand.exists ? '' : ' is-missing'}`}>
                          <input
                            type="radio"
                            name="keep-duplicate-file"
                            checked={selectedPath === cand.download_path}
                            disabled={!cand.exists}
                            onChange={() => setSelectedPath(cand.download_path)}
                          />
                          <span className="keep-card-body">
                            <span className="keep-card-path">{cand.download_path}</span>
                            <span className="keep-card-meta">
                              {cand.exists
                                ? (cand.size_bytes != null ? t('duplicate.keepSize', { size: formatSize(cand.size_bytes) }) : '')
                                : t('duplicate.keepMissing')}
                              {cand.completed_at && ` · ${t('completedAt', { date: formatDate(cand.completed_at, i18n.language) })}`}
                            </span>
                            <span className="dl-chips">
                              {cand.suggested && <span className="badge badge--dot badge-progress">{t('duplicate.keepSuggested')}</span>}
                              {cand.matches_library_name && <span className="badge badge--dot badge-progress">{t('duplicate.keepMatchesName')}</span>}
                            </span>
                          </span>
                        </label>
                      ))}
                      <div className="dl-actions">
                        <button onClick={() => setKeepStep('confirming')} disabled={!selectedCandidate} className="btn-primary">
                          {t('duplicate.keepContinue')}
                        </button>
                        <button onClick={() => setKeepStep('idle')} className="btn-secondary">{t('duplicate.keepCancel')}</button>
                      </div>
                    </div>
                  )}

                  {(keepStep === 'confirming' || keepStep === 'running') && selectedCandidate && (
                    <div role="alertdialog" aria-label={t('duplicate.keepConfirmTitle')} className="keep-confirm">
                      <strong>{t('duplicate.keepConfirmTitle')}</strong>
                      <div>
                        <div className="filter-caption">{t('duplicate.keepConfirmKeep')}</div>
                        <div className="dl-path err-wrap">{selectedCandidate.download_path}</div>
                      </div>
                      <div>
                        {deletedCandidates.length > 0 ? (
                          <>
                            <div className="filter-caption">{t('duplicate.keepConfirmDelete')}</div>
                            {deletedCandidates.map(c => (
                              <div key={c.download_path} className="dl-path err-wrap">{c.download_path}</div>
                            ))}
                          </>
                        ) : (
                          <div>{t('duplicate.keepConfirmNone')}</div>
                        )}
                      </div>
                      <div className="dl-actions">
                        <button onClick={handleConfirmKeep} disabled={keepStep === 'running'} className="btn-danger">
                          {keepStep === 'running' ? t('duplicate.keepInProgress') : t('duplicate.keepConfirmAction')}
                        </button>
                        <button onClick={() => setKeepStep('picking')} disabled={keepStep === 'running'} className="btn-secondary">
                          {t('duplicate.keepCancel')}
                        </button>
                      </div>
                    </div>
                  )}

                  {keepStep === 'done' && keepResult && (
                    <div className="keep-outcomes">
                      {keepResult.occurrences.map(occ => (
                        <div key={occ.download_info_id} className="keep-outcome">
                          <span className="keep-outcome-path">{occ.download_path}</span>
                          <span className={`badge badge--dot ${occ.outcome === 'kept' ? 'badge-success' : 'badge-neutral'}`}>{keepOutcomeLabel(occ.outcome)}</span>
                        </div>
                      ))}
                      <div className={`dl-note${keepResult.refresh === 'requested' ? '' : ' is-warning'}`}>{refreshLabel(keepResult.refresh)}</div>
                    </div>
                  )}

                  {resolveOutcome && (
                    <div className="keep-outcomes">
                      {resolveOutcome.map(occ => (
                        <div key={occ.download_info_id} className="keep-outcome">
                          <span className="keep-outcome-path">{occ.download_path}</span>
                          <span className="badge badge--dot badge-neutral">
                            {occ.outcome === 'cancelled' ? t('duplicate.outcomeCancelled') : t('duplicate.outcomeUnchanged')}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {item.file_info && (
                <section className="dl-section">
                  <h3 className="drawer-section-title">{t('drawer.fileSection')}</h3>
                  <div className="dl-path">
                    <div className="dl-path-folder">{t('folder', { name: item.file_info.folder_name })}</div>
                    {item.file_info.file_name && <div className="dl-path-file">└─ {item.file_info.file_name}</div>}
                  </div>
                </section>
              )}

              {item.content && (
                <section className="dl-section">
                  <h3 className="drawer-section-title">{t('drawer.contentSection')}</h3>
                  <dl className="dl-facts">
                    <div><dt>{t('facts.title')}</dt><dd>{item.content.title}</dd></div>
                    {item.content.season != null && item.content.episode != null && (
                      <div><dt>{t('facts.episode')}</dt><dd>{t('season', { season: item.content.season, episode: item.content.episode })}</dd></div>
                    )}
                    {item.content.genres && <div><dt>{t('genres')}</dt><dd>{item.content.genres}</dd></div>}
                  </dl>
                </section>
              )}

              <section className="dl-section">
                <h3 className="drawer-section-title">{t('drawer.statusSection')}</h3>
                <div><span className={`badge badge--dot ${status.badgeClass}`}>{status.label}</span></div>
                <dl className="dl-facts">
                  {item.completed_at && <div><dt>{t('facts.completedAt')}</dt><dd className="tabular">{formatDate(item.completed_at, i18n.language)}</dd></div>}
                  {item.updated_at && <div><dt>{t('facts.updatedAt')}</dt><dd className="tabular">{formatDate(item.updated_at, i18n.language)}</dd></div>}
                </dl>
              </section>

              <section className="dl-section">
                <h3 className="drawer-section-title">{t('drawer.sourceSection')}</h3>
                <p className="dl-path-line">{item.url}</p>
              </section>
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
