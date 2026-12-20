import React from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useTranslation } from 'react-i18next';
import { Check, Copy } from 'lucide-react';
import { PlaylistItem } from '../types';
import { formatDate } from '../utils/date';
import {
  getProcessingStatus,
  getDownloadStatus,
  getProcessingStatusBadgeClass,
  getDownloadStatusBadgeClass,
} from '../utils/pipelineState';
import { api, ApiError } from '../services/api';
import { useItemRatings } from '../hooks/useItemRatings';
import { RatingsBadges } from './RatingsBadges';
import { ExternalLinks } from './ExternalLinks';

interface MediaOccurrenceDrawerBodyProps {
  item: PlaylistItem;
  onOpenOverride?: (item: PlaylistItem) => void;
  /**
   * Offers a "Not interested" action. Only the Suggestions tab passes it: the
   * item is then open from a suggestion, and dismissing it is meaningful.
   */
  onDismiss?: (item: PlaylistItem) => void;
}

/**
 * The item-detail content (TMDB, pipeline, force-download, M3U provenance, raw line/URL).
 * Exported separately so it can be embedded without its own `Dialog.Root` (see mobile usage
 * in `RadarrSonarrTab`, where a second dialog/overlay must never be mounted).
 */
export function MediaOccurrenceDrawerBody({ item, onOpenOverride, onDismiss }: MediaOccurrenceDrawerBodyProps) {
  const { t, i18n } = useTranslation('playlist');
  const { t: tSuggestions } = useTranslation('suggestions');
  const rawLineTitleId = React.useId();
  const rawUrlTitleId = React.useId();
  const [copiedText, setCopiedText] = React.useState<'content' | 'url' | null>(null);
  const [forceDownloadStatus, setForceDownloadStatus] = React.useState<'idle' | 'loading' | 'queued' | 'error'>('idle');
  const [forceDownloadError, setForceDownloadError] = React.useState<string | null>(null);

  // Ratings are requested only for an item matched to a movie or TV show, and
  // load in the background: nothing below waits for them.
  const isMovieItem = item.content_type === 'movies';
  const isMatched = !!(isMovieItem ? item.movie : item.tvshow);
  const { ratings, loading: ratingsLoading } = useItemRatings(item.id, isMatched);

  const isForceDownloadEligible = !!(item.movie || item.tvshow)
    && item.state !== 'downloaded'
    && item.state !== 'downloading';

  const handleForceDownload = async () => {
    setForceDownloadStatus('loading');
    setForceDownloadError(null);
    try {
      await api.forceDownload(item.id);
      setForceDownloadStatus('queued');
    } catch (err) {
      setForceDownloadStatus('error');
      setForceDownloadError(err instanceof ApiError ? err.message : t('drawer.forceDownload.genericError'));
    }
  };

  const handleCopy = (text: string, type: 'content' | 'url') => {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedText(type);
      setTimeout(() => setCopiedText(null), 2000);
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', flex: 1, paddingBottom: '1rem' }}>

      {/* Action bar: Associate + Force Download */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        <div style={{ display: 'flex', flexDirection: 'row', gap: '0.5rem', flexWrap: 'wrap' }}>
          {onOpenOverride && (
            <button
              type="button"
              className="btn-primary"
              onClick={() => onOpenOverride(item)}
              title={t('drawer.associate.title')}
            >
              {t('drawer.associate.action')}
            </button>
          )}
          <button
            type="button"
            className="btn-secondary"
            disabled={!isForceDownloadEligible || forceDownloadStatus === 'loading'}
            onClick={handleForceDownload}
            title={!isForceDownloadEligible ? (
              !(item.movie || item.tvshow)
                ? t('drawer.forceDownload.unavailableNotMatched')
                : t('drawer.forceDownload.unavailableAlreadyHandled')
            ) : undefined}
          >
            {forceDownloadStatus === 'loading' ? t('drawer.forceDownload.loading') : t('drawer.forceDownload.action')}
          </button>
          {onDismiss && (
            <button type="button" className="btn-secondary" onClick={() => onDismiss(item)}>
              {tSuggestions('drawer.dismiss')}
            </button>
          )}
        </div>
        {!isForceDownloadEligible && (
          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
            {!(item.movie || item.tvshow)
              ? t('drawer.forceDownload.unavailableNotMatched')
              : t('drawer.forceDownload.unavailableAlreadyHandled')}
          </span>
        )}
        {forceDownloadStatus === 'queued' && (
          <span className="badge badge-success" style={{ fontSize: '0.8rem' }}>
            {t('drawer.forceDownload.queued')}
          </span>
        )}
        {forceDownloadStatus === 'error' && (
          <span className="badge badge-failed" style={{ fontSize: '0.8rem' }}>
            {t('drawer.forceDownload.errorPrefix')} {forceDownloadError}
          </span>
        )}
      </div>

      {/* Section 1: Enrichissement Métadonnées */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <h3 className="drawer-section-title">
          {t('drawer.tmdbSection')}
        </h3>
        {(() => {
          const isMovie = item.content_type === 'movies';
          const tmdb = isMovie ? item.movie : item.tvshow;
          const legacySeasonEpisode = item as PlaylistItem & { season?: number; episode?: number };
          if (tmdb) {
            const posterUrl = tmdb.poster_path ? `https://image.tmdb.org/t/p/w342${tmdb.poster_path}` : null;
            const tmdbUrl = tmdb.tmdb_id ? `https://www.themoviedb.org/${isMovie ? 'movie' : 'tv'}/${tmdb.tmdb_id}` : null;
            const imdbUrl = tmdb.imdb_id ? `https://www.imdb.com/title/${tmdb.imdb_id}` : null;
            const tvdbUrl = tmdb.tvdb_id ? `https://thetvdb.com/?tab=series&id=${tmdb.tvdb_id}` : null;
            return (
              <div className="tmdb-card">
                <div className="tmdb-card-head">
                  {posterUrl && (
                    <img
                      className="tmdb-card-poster"
                      src={posterUrl}
                      alt={t('drawer.posterAlt', { title: tmdb.tmdb_title })}
                    />
                  )}
                  <div className="tmdb-card-identity">
                    <div className="tmdb-card-title">
                      {tmdb.tmdb_title} <span className="tmdb-card-year">({tmdb.tmdb_year})</span>
                    </div>
                    <dl className="tmdb-card-facts">
                      {tmdb.genres && (
                        <div className="tmdb-card-fact">
                          <dt>{t('drawer.genres')}</dt>
                          <dd>{tmdb.genres}</dd>
                        </div>
                      )}
                      {isMovie && item.movie?.duration && (
                        <div className="tmdb-card-fact">
                          <dt>{t('drawer.duration')}</dt>
                          <dd>{t('drawer.durationMinutes', { count: item.movie.duration })}</dd>
                        </div>
                      )}
                      {!isMovie && (item.tvshow?.season !== undefined || legacySeasonEpisode.season !== undefined) && (
                        <div className="tmdb-card-fact">
                          <dt>{t('drawer.position')}</dt>
                          <dd>
                            {t('drawer.seasonEpisode', {
                              season: item.tvshow?.season ?? legacySeasonEpisode.season,
                              episode: item.tvshow?.episode ?? legacySeasonEpisode.episode,
                            })}
                          </dd>
                        </div>
                      )}
                      <div className="tmdb-card-fact tmdb-card-fact--quiet">
                        <dt>{t('drawer.tmdbId')}</dt>
                        <dd>{tmdb.tmdb_id}</dd>
                      </div>
                    </dl>
                  </div>
                </div>
                <div className="media-links-row">
                  <RatingsBadges ratings={ratings} loading={ratingsLoading} tmdbUrl={tmdbUrl} />
                  <ExternalLinks imdbUrl={imdbUrl} tvdbUrl={tvdbUrl} />
                </div>
                {tmdb.overview && (
                  <p className="tmdb-card-synopsis">
                    <strong>{t('drawer.synopsis')}</strong> {tmdb.overview}
                  </p>
                )}
              </div>
            );
          } else {
            return (
              <div style={{ backgroundColor: 'var(--bg-app)', border: '1px dashed var(--border-color)', borderRadius: 'var(--radius-md)', padding: '1rem', textAlign: 'center', color: 'var(--text-muted)', fontStyle: 'italic', fontSize: '0.85rem' }}>
                {t('drawer.noTmdbAssociation', { type: item.content_type })}
              </div>
            );
          }
        })()}
      </div>

      {/* Section 2: État du Pipeline d'Ingestion */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <h3 className="drawer-section-title">
          {t('drawer.pipelineSection')}
        </h3>
        <div className="pipeline">
          <dl className="pipeline-stages">
            <div className="pipeline-stage">
              <dt>{t('drawer.processingStatus')}</dt>
              <dd className="pipeline-stage-status">
                <span className={`badge ${getProcessingStatusBadgeClass(getProcessingStatus(item.state))}`}>
                  {getProcessingStatus(item.state)}
                </span>
              </dd>
              <dd className="pipeline-stage-date">
                <span>{t('drawer.importDate')}</span>
                <span>{formatDate(item.created_at, i18n.language)}</span>
              </dd>
            </div>
            <div className="pipeline-stage">
              <dt>{t('drawer.downloadStatus')}</dt>
              <dd className="pipeline-stage-status">
                <span className={`badge ${getDownloadStatusBadgeClass(getDownloadStatus(item.state))}`}>
                  {getDownloadStatus(item.state) === 'not_downloaded' ? t('pipelineStatus.notDownloaded') : getDownloadStatus(item.state)}
                </span>
              </dd>
              <dd className={`pipeline-stage-date${item.downloaded_at ? '' : ' pipeline-stage-date--empty'}`}>
                <span>{t('drawer.downloadDate')}</span>
                <span>{item.downloaded_at ? formatDate(item.downloaded_at, i18n.language) : '—'}</span>
              </dd>
            </div>
          </dl>
          <dl className="pipeline-facts">
            <div className="pipeline-fact">
              <dt>{t('drawer.contentType')}</dt>
              <dd className="pipeline-fact-type">{item.content_type}</dd>
            </div>
            {item.override_by && (
              <div className="pipeline-fact">
                <dt>{t('drawer.overriddenBy')}</dt>
                <dd className="pipeline-fact-override">{item.override_by}</dd>
              </div>
            )}
            {item.override_at && (
              <div className="pipeline-fact">
                <dt>{t('drawer.overriddenAt')}</dt>
                <dd>{formatDate(item.override_at, i18n.language)}</dd>
              </div>
            )}
          </dl>
        </div>
      </div>

      {/* Section 3: Informations de Provenance M3U */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <h3 className="drawer-section-title">
          {t('drawer.m3uSection')}
        </h3>
        <dl className="m3u-origin">
          <div className="m3u-origin-row">
            <dt>{t('drawer.originalName')}</dt>
            <dd className="m3u-origin-name">{item.tvg_name}</dd>
          </div>
          <div className="m3u-origin-row">
            <dt>{t('drawer.originalCategory')}</dt>
            <dd>{item.group_title}</dd>
          </div>
          <div className="m3u-origin-row">
            <dt>{t('drawer.m3uLineNumber')}</dt>
            <dd>
              {item.line_number > 0 ? (
                <span className="m3u-origin-line">{t('drawer.line', { number: item.line_number })}</span>
              ) : (
                <span className="m3u-origin-unknown">{t('drawer.unknownLegacyImport')}</span>
              )}
            </dd>
          </div>
        </dl>
      </div>

      {/* Section 4: Ligne M3U d'origine complète (Copiable) */}
      <div className="drawer-raw">
        <div className="drawer-section-head">
          <h3 className="drawer-section-title" id={rawLineTitleId}>
            {t('drawer.rawLineSection')}
          </h3>
          <button
            type="button"
            className={`copy-btn${copiedText === 'content' ? ' copy-btn--done' : ''}`}
            aria-label={t('drawer.copyRawLine')}
            onClick={() => handleCopy(item.line_content, 'content')}
          >
            {copiedText === 'content' ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
            <span aria-live="polite">{copiedText === 'content' ? t('drawer.copiedBang') : t('drawer.copyIcon')}</span>
          </button>
        </div>
        <pre className="technical-block" tabIndex={0} role="region" aria-labelledby={rawLineTitleId}>
          {item.line_content}
        </pre>
      </div>

      {/* Section 5: URL Brute de streaming (Copiable) */}
      {item.line_url && (
        <div className="drawer-raw">
          <div className="drawer-section-head">
            <h3 className="drawer-section-title" id={rawUrlTitleId}>
              {t('drawer.rawUrlSection')}
            </h3>
            <button
              type="button"
              className={`copy-btn${copiedText === 'url' ? ' copy-btn--done' : ''}`}
              aria-label={t('drawer.copyRawUrl')}
              onClick={() => handleCopy(item.line_url!, 'url')}
            >
              {copiedText === 'url' ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
              <span aria-live="polite">{copiedText === 'url' ? t('drawer.copiedBang') : t('drawer.copyIcon')}</span>
            </button>
          </div>
          <pre className="technical-block technical-block--url" tabIndex={0} role="region" aria-labelledby={rawUrlTitleId}>
            {item.line_url}
          </pre>
        </div>
      )}

    </div>
  );
}

interface MediaOccurrenceDrawerProps {
  item: PlaylistItem | null;
  onOpenChange: (open: boolean) => void;
  contentClassName?: string;
  withOverlay?: boolean;
  modal?: boolean;
  onOpenOverride?: (item: PlaylistItem) => void;
  /** When set, a link above the details returns to the series panel the item was opened from. */
  backLabel?: string;
  onBack?: () => void;
}

export function MediaOccurrenceDrawer({
  item,
  onOpenChange,
  contentClassName = 'drawer-content',
  withOverlay = true,
  modal = true,
  onOpenOverride,
  backLabel,
  onBack,
}: MediaOccurrenceDrawerProps) {
  const { t } = useTranslation('playlist');

  return (
    <Dialog.Root open={!!item} onOpenChange={onOpenChange} modal={modal}>
      <Dialog.Portal>
        {withOverlay && <Dialog.Overlay className="drawer-overlay" />}
        <Dialog.Content className={contentClassName}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '1rem' }}>
            <Dialog.Title style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--primary-slate)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              {t('drawer.title')}
            </Dialog.Title>
            <Dialog.Close className="btn-secondary" style={{ padding: '0.25rem 0.6rem', fontSize: '0.8rem', borderRadius: 'var(--radius-sm)' }}>
              {t('drawer.close')}
            </Dialog.Close>
          </div>

          <Dialog.Description style={{ display: 'none' }}>
            {t('drawer.description')}
          </Dialog.Description>

          {onBack && backLabel && (
            <button type="button" className="back-link" style={{ marginBottom: '1rem' }} onClick={onBack}>
              {backLabel}
            </button>
          )}

          {item && <MediaOccurrenceDrawerBody key={item.id} item={item} onOpenOverride={onOpenOverride} />}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
