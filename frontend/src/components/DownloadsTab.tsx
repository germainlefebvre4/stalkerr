import React, { useState } from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import * as Dialog from '@radix-ui/react-dialog';
import { useTranslation } from 'react-i18next';
import { DownloadEnriched } from '../types';
import { formatDate } from '../utils/date';
import { inkIndex } from '../utils/playlistCards';
import {
  downloadProgress, downloadResolution, downloadStatusInfo, downloadTitle, downloadTypeLabel, isProgressStatus, megabytes,
} from '../utils/downloadsView';
import { DownloadsFilterBar } from './DownloadsFilterBar';
import { DownloadsSummaryList } from './DownloadsSummaryList';
import { Pagination } from './Pagination';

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
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const selectedItem = downloads.find(d => d.id === selectedId) ?? null;
  const [isResyncing, setIsResyncing] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);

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
  const title = item ? downloadTitle(item) : '';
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
                <div className="arr-hero" data-ink={inkIndex(title)}>
                  <h3>{title}</h3>
                  <span className="dl-hero-meta">
                    {item.content?.year ? <span className="tabular">{item.content.year}</span> : null}
                    <span>{downloadTypeLabel(item, t)}</span>
                  </span>
                </div>

                <section className="dl-section">
                  <h3 className="drawer-section-title">{t('drawer.statusSection')}</h3>
                  <div><span className={`badge badge--dot ${status.badgeClass}`}>{status.label}</span></div>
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
                </section>

                {item.status === 'failed' && item.error_message && (
                  <section className="dl-section">
                    <h3 className="drawer-section-title">{t('drawer.errorSection')}</h3>
                    <div className="arr-panel-error" role="alert">{item.error_message}</div>
                  </section>
                )}

                {(item.file_info || item.download_path || item.url) && (
                  <section className="dl-section">
                    <h3 className="drawer-section-title">{t('drawer.fileSection')}</h3>
                    {item.file_info && (
                      <div className="dl-path">
                        <div className="dl-path-folder">{t('folder', { name: item.file_info.folder_name })}</div>
                        {item.file_info.file_name && <div className="dl-path-file">└─ {item.file_info.file_name}</div>}
                      </div>
                    )}
                    {item.status === 'completed' && item.download_path ? (
                      <p className="dl-path-line">{item.download_path}</p>
                    ) : item.target_path || item.staging_path ? (
                      <div className="dl-path-lines">
                        {item.target_path && <p className="dl-path-line">{t('plannedPath', { path: item.target_path })}</p>}
                        {item.staging_path && <p className="dl-path-line is-muted">{t('stagingPath', { path: item.staging_path })}</p>}
                      </div>
                    ) : (
                      <p className="dl-path-line">{item.url}</p>
                    )}
                  </section>
                )}

                {item.file_info && (
                  <section className="dl-section">
                    <h3 className="drawer-section-title">{t('drawer.technicalSection')}</h3>
                    <dl className="dl-facts">
                      <div><dt>{t('facts.format')}</dt><dd>{item.file_info.extension.toUpperCase() || t('unknownFormat')}</dd></div>
                      <div><dt>{t('facts.resolution')}</dt><dd className="tabular">{resolution || t('unknownResolution')}</dd></div>
                      {item.file_size ? <div><dt>{t('facts.size')}</dt><dd className="tabular">{t('sizeMb', { size: megabytes(item.file_size, 1) })}</dd></div> : null}
                      {item.content?.duration ? <div><dt>{t('facts.duration')}</dt><dd className="tabular">{t('durationMin', { count: item.content.duration })}</dd></div> : null}
                      {item.completed_at ? <div><dt>{t('facts.completed')}</dt><dd className="tabular">{formatDate(item.completed_at, i18n.language)}</dd></div> : null}
                      {item.content?.genres ? <div><dt>{t('facts.genres')}</dt><dd>{item.content.genres}</dd></div> : null}
                    </dl>
                  </section>
                )}

                {item.file_info && (
                  <section className="dl-section">
                    <h3 className="drawer-section-title">{t('drawer.validationSection')}</h3>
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
                  </section>
                )}

                {(isCompleted || isCancelEligible) && (
                  <section className="dl-section">
                    <h3 className="drawer-section-title">{t('drawer.actionsSection')}</h3>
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
                  </section>
                )}
              </div>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </Tabs.Content>
  );
}
