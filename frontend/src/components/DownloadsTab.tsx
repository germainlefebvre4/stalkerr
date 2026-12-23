import React, { useState } from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import * as Dialog from '@radix-ui/react-dialog';
import { useTranslation } from 'react-i18next';
import { DownloadEnriched } from '../types';
import { formatDate } from '../utils/date';
import {
  downloadProgress, downloadResolution, downloadStatusInfo, downloadTitle, downloadTypeLabel, downloadWork, isProgressStatus, megabytes,
} from '../utils/downloadsView';
import { DownloadsFilterBar } from './DownloadsFilterBar';
import { DownloadsSummaryList } from './DownloadsSummaryList';
import { Pagination } from './Pagination';
import { TitleHero, WorkSummary } from './TitleHero';
import { SourceUrl } from './SourceUrl';
import { redactUrls } from '../utils/urls';
import { useBackToClose } from '../hooks/useBackToClose';

interface DownloadsTabProps {
  downloads: DownloadEnriched[];
  downloadsLoading: boolean;
  statusFilter: string;
  setStatusFilter: (status: string) => void;
  typeFilter: string;
  setTypeFilter: (type: string) => void;
  problemFilter: string;
  setProblemFilter: (problem: string) => void;
  searchInput: string;
  setSearchInput: (value: string) => void;
  cancelledHidden: number;
  downloadsTotal: number;
  downloadsPage: number;
  setDownloadsPage: React.Dispatch<React.SetStateAction<number>>;
  downloadsLimit: number;
  setDownloadsLimit: (limit: number) => void;
  onFetchDownloads: () => void;
  onOpenMoveDialog: (item: DownloadEnriched) => void;
  onOpenRenameDialog: (item: DownloadEnriched) => void;
  onResyncPath: (item: DownloadEnriched) => Promise<void>;
  onCancelDownload: (item: DownloadEnriched) => Promise<void>;
}

export function DownloadsTab({
  downloads,
  downloadsLoading,
  statusFilter,
  setStatusFilter,
  typeFilter,
  setTypeFilter,
  problemFilter,
  setProblemFilter,
  searchInput,
  setSearchInput,
  cancelledHidden,
  downloadsTotal,
  downloadsPage,
  setDownloadsPage,
  downloadsLimit,
  setDownloadsLimit,
  onFetchDownloads,
  onOpenMoveDialog,
  onOpenRenameDialog,
  onResyncPath,
  onCancelDownload
}: DownloadsTabProps) {
  const { t, i18n } = useTranslation('downloads');
  const { t: tPlaylist } = useTranslation('playlist');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const selectedItem = downloads.find(d => d.id === selectedId) ?? null;
  const [isResyncing, setIsResyncing] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  useBackToClose(!!selectedItem, () => setSelectedId(null));

  const handleResyncClick = () => {
    if (!selectedItem) return;
    setIsResyncing(true);
    onResyncPath(selectedItem).finally(() => setIsResyncing(false));
  };

  const handleCancelClick = () => {
    if (!selectedItem) return;
    setIsCancelling(true);
    onCancelDownload(selectedItem).finally(() => setIsCancelling(false));
  };

  if (selectedId !== null && !selectedItem) {
    setSelectedId(null);
  }

  const item = selectedItem;
  const progress = item ? downloadProgress(item) : 0;
  const isCompleted = item?.status === 'completed';
  const isCancelEligible = item?.status === 'pending' || item?.status === 'failed' || item?.status === 'retrying';
  const status = item ? downloadStatusInfo(item, t) : null;
  const resolution = item ? downloadResolution(item) : undefined;
  const work = item ? downloadWork(item) : undefined;
  const tmdb = work?.content_type === 'movies' ? work.movie : work?.tvshow;
  const heroTitle = tmdb?.tmdb_title ?? (item ? downloadTitle(item) : '');
  const hasYearIssue = item?.file_info && !item.file_info.has_year_in_path;
  const hasYearMismatch = item?.file_info?.year_mismatch;
  const hasFormatIssue = item?.file_info && !item.file_info.is_valid_format;
  const resolutionLower = item?.file_info?.detected_resolution?.toLowerCase() || '';
  const isLowQuality = resolutionLower === '480p' || resolutionLower === '360p';

  return (
    <Tabs.Content value="downloads" className="downloads-page">
      <header className="arr-header">
        <div>
          <h2 className="arr-title">{t('heading')}</h2>
          <p className="arr-subtitle">{t('subtitle')}</p>
        </div>
      </header>

      <DownloadsFilterBar
        searchInput={searchInput}
        setSearchInput={setSearchInput}
        onRefresh={onFetchDownloads}
        statusFilter={statusFilter}
        setStatusFilter={setStatusFilter}
        typeFilter={typeFilter}
        setTypeFilter={setTypeFilter}
        problemFilter={problemFilter}
        setProblemFilter={setProblemFilter}
      />

      <DownloadsSummaryList
        downloads={downloads}
        loading={downloadsLoading}
        onRowClick={row => setSelectedId(row.id)}
      />

      {statusFilter === 'active' && cancelledHidden > 0 && (
        <button type="button" onClick={() => setStatusFilter('cancelled')} className="btn-secondary dl-hidden-cancelled">
          {t('cancelledHidden', { count: cancelledHidden })}
        </button>
      )}

      <Pagination
        total={downloadsTotal}
        page={downloadsPage}
        setPage={setDownloadsPage}
        limit={downloadsLimit}
        setLimit={setDownloadsLimit}
        limitOptions={[10, 20, 50, 100]}
      />

      {/* Detail sidepanel */}
      <Dialog.Root open={!!item} onOpenChange={(open) => !open && setSelectedId(null)}>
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
                <TitleHero title={heroTitle} posterPath={tmdb?.poster_path} item={work}>
                  <WorkSummary
                    year={item.content?.year}
                    season={item.content?.season}
                    episode={item.content?.episode}
                    duration={item.content?.duration}
                  />
                  {!work && <span>{downloadTypeLabel(item, t)}</span>}
                </TitleHero>

                <section className="dl-section">
                  <h3 className="drawer-section-title">{t('drawer.fileSection')}</h3>
                  <div className="occ-status">
                    <div className="occ-state">
                      <span className={`badge badge--dot ${status.badgeClass}`}>{status.label}</span>
                      {item.completed_at && (
                        <p className="occ-dates tabular">
                          <span>{tPlaylist('drawer.downloadedOn', { date: formatDate(item.completed_at, i18n.language) })}</span>
                        </p>
                      )}
                    </div>
                    {(isCompleted || isCancelEligible) && (
                      <div className="dl-actions">
                        {isCompleted && (
                          <>
                            <button onClick={() => onOpenMoveDialog(item)} className="btn-primary">{t('move')}</button>
                            <button onClick={() => onOpenRenameDialog(item)} className="btn-secondary">{t('rename')}</button>
                            <button onClick={handleResyncClick} disabled={isResyncing} className="btn-secondary">
                              {isResyncing ? t('resync.inProgress') : t('resync.action')}
                            </button>
                          </>
                        )}
                        {isCancelEligible && (
                          <button onClick={handleCancelClick} disabled={isCancelling} className="btn-danger">
                            {isCancelling ? t('cancel.inProgress') : t('cancel.action')}
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {isProgressStatus(item) && (
                    <div className="dl-progress">
                      <span className="dl-progress-text tabular">
                        <span>{t('progress', { percent: progress })}</span>
                        {item.file_size ? (
                          <span>{t('progressSize', { downloaded: megabytes(item.bytes_downloaded || 0, 1), total: megabytes(item.file_size, 1) })}</span>
                        ) : null}
                      </span>
                      <span
                        className="dl-bar"
                        role="progressbar"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={progress}
                        aria-label={t('progress', { percent: progress })}
                      >
                        <i style={{ width: `${progress}%` }} />
                      </span>
                    </div>
                  )}

                  {item.status === 'failed' && item.error_message && (
                    <div className="arr-panel-error" role="alert">{redactUrls(item.error_message)}</div>
                  )}

                  {/* One well for the file and all that is known about it: its
                      name, the checks it passed or failed, its specs, then where
                      it is. */}
                  <div className="dl-file">
                    {item.file_info && (
                      <>
                        <div className="dl-path">
                          <div className="dl-path-folder">{t('folder', { name: item.file_info.folder_name })}</div>
                          {item.file_info.file_name && <div className="dl-path-file">└─ {item.file_info.file_name}</div>}
                        </div>

                        <div>
                          <h4 className="sr-only">{t('drawer.validationSection')}</h4>
                          <div className="dl-chips">
                            {isLowQuality && (
                              <span className="badge badge--dot badge-pending">{t('lowQualityBadge', { resolution: item.file_info.detected_resolution })}</span>
                            )}
                            {hasYearIssue ? (
                              <span className="badge badge--dot badge-failed">{t('missingYearBadge')}</span>
                            ) : hasYearMismatch ? (
                              <span className="badge badge--dot badge-failed" title={t('incorrectYearTitle')}>{t('incorrectYearBadge')}</span>
                            ) : (
                              <span className="badge badge--dot badge-success">{t('yearOkBadge')}</span>
                            )}
                            {hasFormatIssue ? (
                              <span className="badge badge--dot badge-failed">{t('unknownFormatBadge')}</span>
                            ) : (
                              <span className="badge badge--dot badge-success">{t('formatOkBadge')}</span>
                            )}
                          </div>
                        </div>

                        <div>
                          <h4 className="sr-only">{t('drawer.technicalSection')}</h4>
                          <dl className="dl-facts">
                            <div><dt>{t('facts.format')}</dt><dd>{item.file_info.extension.toUpperCase() || t('unknownFormat')}</dd></div>
                            <div><dt>{t('facts.resolution')}</dt><dd className="tabular">{resolution || t('unknownResolution')}</dd></div>
                            {item.file_size ? <div><dt>{t('facts.size')}</dt><dd className="tabular">{t('sizeMb', { size: megabytes(item.file_size, 1) })}</dd></div> : null}
                          </dl>
                        </div>
                      </>
                    )}

                    {item.status === 'completed' && item.download_path ? (
                      <div className="dl-path-lines">
                        <p className="dl-path-line">{item.download_path}</p>
                      </div>
                    ) : item.target_path || item.staging_path ? (
                      <div className="dl-path-lines">
                        {item.target_path && <p className="dl-path-line">{t('plannedPath', { path: item.target_path })}</p>}
                        {item.staging_path && <p className="dl-path-line is-muted">{t('stagingPath', { path: item.staging_path })}</p>}
                      </div>
                    ) : (
                      <SourceUrl url={item.url} />
                    )}
                  </div>
                </section>
              </div>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </Tabs.Content>
  );
}
