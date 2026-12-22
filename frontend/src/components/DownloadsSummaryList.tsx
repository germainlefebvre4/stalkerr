import { ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { DownloadEnriched } from '../types';
import {
  downloadProgress, downloadResolution, downloadStatusInfo, downloadTitle, downloadTypeLabel, isProgressStatus, megabytes,
} from '../utils/downloadsView';
import { PosterSlab } from './PosterSlab';

interface DownloadsSummaryListProps {
  downloads: DownloadEnriched[];
  loading: boolean;
  onRowClick: (item: DownloadEnriched) => void;
}

function ProgressCell({ item, t }: { item: DownloadEnriched; t: TFunction }) {
  if (isProgressStatus(item)) {
    const percent = downloadProgress(item);
    const total = item.total_bytes || item.file_size || 0;
    return (
      <span className="dl-progress">
        <span className="dl-progress-text tabular">
          <span>{t('progressShort', { percent })}</span>
          {total > 0 && <span>{t('progressSize', { downloaded: megabytes(item.bytes_downloaded || 0), total: megabytes(total) })}</span>}
        </span>
        <span className="dl-bar" aria-hidden="true"><i style={{ width: `${percent}%` }} /></span>
      </span>
    );
  }
  if (item.status === 'completed') {
    return (
      <span className="dl-progress">
        {item.file_size ? <span className="dl-progress-text tabular"><span>{t('sizeMb', { size: megabytes(item.file_size) })}</span></span> : null}
        <span className="dl-bar is-done" aria-hidden="true"><i style={{ width: '100%' }} /></span>
      </span>
    );
  }
  if (item.status === 'failed' && item.retry_count > 0) {
    return <span className="dl-progress"><span className="dl-progress-text">{t('attempts', { count: item.retry_count })}</span></span>;
  }
  return <span className="dl-progress"><span className="dl-progress-text" aria-hidden="true">—</span></span>;
}

export function DownloadsSummaryList({ downloads, loading, onRowClick }: DownloadsSummaryListProps) {
  const { t } = useTranslation('downloads');

  if (loading) return <div className="arr-state">{t('loading')}</div>;
  if (downloads.length === 0) return <div className="arr-state">{t('empty')}</div>;

  return (
    <div className="dl-list">
      <div className="dl-row dl-row--header" aria-hidden="true">
        <span />
        <span>{t('summary.headers.title')}</span>
        <span>{t('summary.headers.status')}</span>
        <span>{t('summary.headers.progress')}</span>
        <span />
      </div>
      <ul>
        {downloads.map(item => {
          const title = downloadTitle(item);
          const resolution = downloadResolution(item);
          const { label, badgeClass } = downloadStatusInfo(item, t);
          return (
            <li key={item.id}>
              <button type="button" className="dl-row" onClick={() => onRowClick(item)}>
                <PosterSlab title={title} posterPath={item.content?.movie?.poster_path ?? item.content?.tvshow?.poster_path} />
                <span className="dl-title">
                  <span className="dl-title-main">
                    <b>{title}</b>
                    {item.content?.year ? <small className="tabular">{item.content.year}</small> : null}
                  </span>
                  <span className="dl-meta">
                    {downloadTypeLabel(item, t)}
                    {resolution && <> · <span className="tabular">{resolution}</span></>}
                  </span>
                </span>
                <span className="dl-cells">
                  <span className="dl-cell"><span className={`badge badge--dot ${badgeClass}`}>{label}</span></span>
                  <span className="dl-cell dl-cell--progress"><ProgressCell item={item} t={t} /></span>
                </span>
                <ChevronRight size={16} className="arr-chevron" aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
