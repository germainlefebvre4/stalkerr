import { Clapperboard, Tv } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useDismissedSuggestions, dismissedKey } from '../hooks/useDismissedSuggestions';
import { formatDate } from '../utils/date';
import { inkIndex } from '../utils/playlistCards';
import { Pagination } from './Pagination';

interface DismissedSuggestionsViewProps {
  /** Runs after a title was restored, so the suggestions and the dismissed count refresh. */
  onRestored: () => void;
}

/**
 * The titles the user dismissed, most recent first, each with a "Restore"
 * button. Mounted only while the view is open, so nothing is requested when it
 * is closed. A title that is no longer stored is still listed, by its TMDB id,
 * so it can be restored.
 */
export function DismissedSuggestionsView({ onRestored }: DismissedSuggestionsViewProps) {
  const { t, i18n } = useTranslation('suggestions');
  const {
    page, setPage, pageSize, items, total, loading, error, reload,
    restore, restoring, restoreError, clearRestoreError,
  } = useDismissedSuggestions(true, onRestored);

  const showLoading = loading && items.length === 0 && !error;
  const showEmpty = !loading && !error && total === 0;

  return (
    <section className="suggestions-section suggestions-dismissed" aria-label={t('dismissed.heading')} aria-busy={loading}>
      {restoreError && (
        <p className="suggestions-notice suggestions-notice--error" role="alert">
          {t('dismissed.restoreError')}{' '}
          <button type="button" className="suggestions-link-button" onClick={clearRestoreError}>{t('states.close')}</button>
        </p>
      )}

      {error && (
        <div className="arr-state arr-state--error" role="alert">
          <p className="suggestions-state-body">{t('dismissed.errorBody')}</p>
          <button type="button" className="btn-primary" onClick={reload}>{t('states.retry')}</button>
        </div>
      )}

      {showLoading && <p className="arr-state" role="status">{t('dismissed.loading')}</p>}

      {showEmpty && <p className="arr-state" role="status">{t('dismissed.empty')}</p>}

      {items.length > 0 && (
        <>
          <ul className="suggestions-dismissed-list">
            {items.map(entry => {
              const key = dismissedKey(entry);
              const title = entry.title || t('dismissed.unknownTitle', { id: entry.tmdb_id });
              return (
                <li key={key} className="suggestions-dismissed-item" data-media-type={entry.media_type}>
                  <span className="arr-poster suggestion-card-slab" data-ink={inkIndex(title)} aria-hidden="true">
                    {entry.media_type === 'movie' ? <Clapperboard size={20} /> : <Tv size={20} />}
                  </span>
                  <div className="suggestions-dismissed-main">
                    <div className="suggestion-card-title-row">
                      <span className="suggestion-card-title">{title}</span>
                      {entry.year ? <span className="suggestion-card-year tabular">({entry.year})</span> : null}
                    </div>
                    <div className="suggestion-card-meta">
                      <span className="badge badge-neutral">{t(entry.media_type === 'movie' ? 'card.movie' : 'card.tv')}</span>
                      <span className="suggestion-card-genres">
                        {t('dismissed.dismissedOn', { date: formatDate(entry.dismissed_at, i18n.language) })}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn-secondary suggestions-dismissed-restore"
                    aria-label={t('dismissed.restoreLabel', { title })}
                    disabled={restoring.has(key)}
                    onClick={() => void restore(entry)}
                  >
                    {t('dismissed.restore')}
                  </button>
                </li>
              );
            })}
          </ul>
          <Pagination total={total} page={page} setPage={setPage} limit={pageSize} />
        </>
      )}
    </section>
  );
}
