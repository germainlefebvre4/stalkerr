import { ArrowRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { coveragePercent } from '../utils/arrStatus';

interface ArrSummaryPanelProps {
  service: 'radarr' | 'sonarr';
  icon: string;
  heading: string;
  monitored: number | null | undefined;
  matched: number | null | undefined;
  /** Error code reported by the service itself (unreachable, not configured...). */
  serviceError?: string;
  /** Error code of the whole stats request. */
  statsError: string | null;
  loading: boolean;
  onOpen: (unmatchedOnly: boolean) => void;
  onRetry: () => void;
}

// One service of the Résumé: how much of what Radarr/Sonarr monitors the
// playlist already covers. The whole panel is one click target (a stretched
// link on the button), so it stays a single stop for keyboard and screen
// readers. A failed panel is not clickable: it offers a retry instead.
export function ArrSummaryPanel({
  service, icon, heading, monitored, matched, serviceError, statsError, loading, onOpen, onRetry,
}: ArrSummaryPanelProps) {
  const { t } = useTranslation('radarrSonarr');
  const { t: tCommon } = useTranslation('common');

  const failed = Boolean(statsError || serviceError);
  const pending = loading && monitored === undefined && !failed;
  const coverage = coveragePercent(matched, monitored);
  const unmatched = monitored != null && matched != null ? monitored - matched : null;
  const errorCode = statsError ?? serviceError;
  const clickable = !failed && !pending;

  return (
    <section className={`arr-panel${clickable ? ' arr-panel--link' : ''}`} aria-label={heading}>
      <header className="arr-panel-header">
        <img src={icon} alt="" className="arr-panel-icon" />
        <h3>{heading}</h3>
        {!pending && (
          <span className={`arr-panel-state ${failed ? 'is-failed' : 'is-ok'}`}>
            <span className="arr-panel-dot" aria-hidden="true" />
            {failed ? t('resume.status.failed') : t('resume.status.success')}
          </span>
        )}
      </header>

      {pending && <div className="arr-panel-note">{t('resume.loading')}</div>}

      {failed && (
        <>
          <div className="arr-panel-error" role="alert">
            {tCommon(`errors.${errorCode}`, { defaultValue: tCommon('errors.generic') })}
          </div>
          <button type="button" className="btn-secondary arr-panel-retry" onClick={onRetry}>{t('retry')}</button>
        </>
      )}

      {!failed && !pending && (
        <>
          {coverage !== null ? (
            <div className="arr-coverage">
              <strong>{coverage} %</strong>
              <span>{t(`resume.coverage.${service}`)}</span>
            </div>
          ) : (
            <div className="arr-coverage">
              <strong>{monitored ?? '-'}</strong>
              <span>{t('resume.monitored')}</span>
            </div>
          )}
          <div
            className="arr-coverage-bar"
            role="img"
            aria-label={`${matched ?? '-'} ${t('resume.matched')}, ${unmatched ?? '-'} ${t('resume.unmatched')}`}
          >
            <i className="is-matched" style={{ width: `${coverage ?? 0}%` }} />
            {coverage !== null && <i className="is-unmatched" style={{ width: `${100 - coverage}%` }} />}
          </div>
          <div className="arr-legend">
            <span><i className="is-matched" aria-hidden="true" /><strong className="tabular">{matched ?? '-'}</strong> {t('resume.matched')}</span>
            <span><i className="is-unmatched" aria-hidden="true" /><strong className="tabular">{unmatched ?? '-'}</strong> {t('resume.unmatched')}</span>
            {coverage !== null && <span><strong className="tabular">{monitored}</strong> {t('resume.monitored')}</span>}
          </div>
          <button type="button" className="arr-panel-cta" onClick={() => onOpen(Boolean(unmatched))}>
            {unmatched ? t('resume.viewUnmatched', { count: unmatched }) : t('resume.viewList')}
            <ArrowRight size={15} aria-hidden="true" />
          </button>
        </>
      )}
    </section>
  );
}
