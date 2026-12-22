import { ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { DownloadEnriched } from '../types';
import { formatDate } from '../utils/date';
import { errorTitle, errorTypeLabel, getErrorReasons } from '../utils/errorReasons';
import { PosterSlab } from './PosterSlab';

interface ErrorsTableProps {
  downloads: DownloadEnriched[];
  loading: boolean;
  onRowClick: (item: DownloadEnriched) => void;
}

// The queue of naming problems, one dense row per download: what it is and where
// it lives under the title, the reasons as chips, and the year evidence on the
// right when a year is part of the problem.
export function ErrorsTable({ downloads, loading, onRowClick }: ErrorsTableProps) {
  const { t, i18n } = useTranslation('errors');

  if (loading) return <div className="arr-state">{t('loading')}</div>;
  if (downloads.length === 0) return <div className="arr-state">{t('empty')}</div>;

  return (
    <div className="err-list">
      <div className="err-row err-row--header" aria-hidden="true">
        <span />
        <span>{t('table.headers.title')}</span>
        <span>{t('table.headers.reasons')}</span>
        <span>{t('table.headers.year')}</span>
        <span />
      </div>
      <ul>
        {downloads.map(item => {
          const title = errorTitle(item);
          const reasons = getErrorReasons(item, t);
          const hasYearReason = reasons.some(r => r.key === 'missing_year' || r.key === 'year_mismatch');
          const extension = item.file_info?.extension || t('unknownExtension');
          return (
            <li key={item.id}>
              <button type="button" className="err-row" onClick={() => onRowClick(item)}>
                <PosterSlab title={title} posterPath={item.content?.movie?.poster_path ?? item.content?.tvshow?.poster_path} />
                <span className="dl-title">
                  <span className="dl-title-main">
                    <b>{title}</b>
                    {item.content?.year ? <small className="tabular">{item.content.year}</small> : null}
                  </span>
                  <span className="dl-meta">
                    {errorTypeLabel(item, t)} · <span className="tabular">{extension}</span>
                    {item.completed_at && <> · {t('completedAt', { date: formatDate(item.completed_at, i18n.language) })}</>}
                  </span>
                  {item.file_info?.folder_name && <span className="err-folder tabular">{item.file_info.folder_name}</span>}
                </span>
                <span className="err-cells">
                  <span className="err-reasons">
                    {reasons.map(reason => (
                      <span key={reason.key} className="badge badge--dot badge-failed">{reason.label}</span>
                    ))}
                  </span>
                  <span className="err-year">
                    {hasYearReason && (
                      <>
                        <span>{t('year.detected', { year: item.file_info?.detected_year ?? t('year.unknown') })}</span>
                        <span>{t('year.expected', { year: item.content?.year ?? t('year.unknown') })}</span>
                      </>
                    )}
                  </span>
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
