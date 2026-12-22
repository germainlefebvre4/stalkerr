import React from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useTranslation } from 'react-i18next';
import { PlaylistItem } from '../types';
import { formatDate } from '../utils/date';
import { api, ApiError } from '../services/api';
import { Check, ChevronRight, Copy } from 'lucide-react';
import { inkIndex, stateBadge } from '../utils/playlistCards';
import { useItemRatings } from '../hooks/useItemRatings';
import { RatingsBadges } from './RatingsBadges';
import { ExternalLinks } from './ExternalLinks';
import { StatusBadge } from './StatusBadge';

interface MediaOccurrenceDrawerBodyProps {
  item: PlaylistItem;
  onOpenOverride?: (item: PlaylistItem) => void;
  /**
   * Offers a "Not interested" action. Only the Suggestions tab passes it: the
   * item is then open from a suggestion, and dismissing it is meaningful.
   */
  onDismiss?: (item: PlaylistItem) => void;
}

function seasonAndEpisode(item: PlaylistItem) {
  const legacy = item as PlaylistItem & { season?: number; episode?: number };
  return {
    season: item.tvshow?.season ?? legacy.season,
    episode: item.tvshow?.episode ?? legacy.episode,
  };
}

/**
 * Where one occurrence stands and what can be done with it: the head of its
 * details. State and dates read on one side, the actions sit beside them.
 */
export function OccurrenceStatus({ item, onOpenOverride, onDismiss }: MediaOccurrenceDrawerBodyProps) {
  const { t, i18n } = useTranslation('playlist');
  const { t: tSuggestions } = useTranslation('suggestions');
  const [forceDownloadStatus, setForceDownloadStatus] = React.useState<'idle' | 'loading' | 'queued' | 'error'>('idle');
  const [forceDownloadError, setForceDownloadError] = React.useState<string | null>(null);

  const matched = !!(item.movie || item.tvshow);
  // Nothing left to force once the file is here or on its way: the state says so.
  const handled = item.state === 'downloaded' || item.state === 'downloading';
  const badge = stateBadge(item.state);
  const date = (value: string) => formatDate(value, i18n.language);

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

  return (
    <section className="dl-section">
      <h3 className="sr-only">{t('drawer.pipelineSection')}</h3>
      <div className="occ-status">
        <div className="occ-state">
          <StatusBadge
            kind={badge?.kind ?? 'missing'}
            label={badge ? t(`cards.badge.${badge.labelKey}`) : t('pipelineStatus.notDownloaded')}
          />
          <p className="occ-dates tabular">
            {item.downloaded_at && <span>{t('drawer.downloadedOn', { date: date(item.downloaded_at) })}</span>}
            <span>{t('drawer.importedOn', { date: date(item.created_at) })}</span>
            {item.override_by && <span>{t('drawer.overriddenBy')} {item.override_by}</span>}
            {item.override_at && <span>{t('drawer.overriddenAt')} {date(item.override_at)}</span>}
          </p>
        </div>
        <div className="dl-actions">
          {!handled && (
            <button
              type="button"
              className={matched ? 'btn-primary' : 'btn-secondary'}
              disabled={!matched || forceDownloadStatus === 'loading'}
              onClick={handleForceDownload}
              title={matched ? undefined : t('drawer.forceDownload.unavailableNotMatched')}
            >
              {forceDownloadStatus === 'loading' ? t('drawer.forceDownload.loading') : t('drawer.forceDownload.action')}
            </button>
          )}
          {onOpenOverride && (
            // The main action while nothing is matched; a correction otherwise.
            <button type="button" className={matched ? 'btn-secondary' : 'btn-primary'} onClick={() => onOpenOverride(item)} title={t('drawer.associate.title')}>
              {t('drawer.associate.action')}
            </button>
          )}
          {onDismiss && (
            <button type="button" className="btn-secondary" onClick={() => onDismiss(item)}>
              {tSuggestions('drawer.dismiss')}
            </button>
          )}
        </div>
      </div>
      {!matched && !handled && <span className="dl-note">{t('drawer.forceDownload.unavailableNotMatched')}</span>}
      {forceDownloadStatus === 'queued' && (
        <span role="status" className="badge badge--dot badge-success occ-chip">{t('drawer.forceDownload.queued')}</span>
      )}
      {forceDownloadStatus === 'error' && (
        <span role="alert" className="badge badge--dot badge-failed occ-chip">
          {t('drawer.forceDownload.errorPrefix')} {forceDownloadError}
        </span>
      )}
    </section>
  );
}

/** Ratings and external pages of the movie or series behind an occurrence. */
export function TmdbLinks({ item }: { item: PlaylistItem }) {
  const isMovie = item.content_type === 'movies';
  const tmdb = isMovie ? item.movie : item.tvshow;

  // Ratings are requested only for an item matched to a movie or TV show, and
  // load in the background: nothing else waits for them.
  const { ratings, loading } = useItemRatings(item.id, !!tmdb);

  if (!tmdb) return null;

  const tmdbUrl = tmdb.tmdb_id ? `https://www.themoviedb.org/${isMovie ? 'movie' : 'tv'}/${tmdb.tmdb_id}` : null;
  const imdbUrl = tmdb.imdb_id ? `https://www.imdb.com/title/${tmdb.imdb_id}` : null;
  const tvdbUrl = tmdb.tvdb_id ? `https://thetvdb.com/?tab=series&id=${tmdb.tvdb_id}` : null;

  return (
    <div className="media-links-row">
      <RatingsBadges ratings={ratings} loading={loading} tmdbUrl={tmdbUrl} />
      <ExternalLinks imdbUrl={imdbUrl} tvdbUrl={tvdbUrl} />
    </div>
  );
}

interface TmdbOverviewProps {
  item: PlaylistItem;
  /** Off where the facts describe a whole series rather than one episode. */
  showPosition?: boolean;
}

/** What TMDB knows about the movie or series behind an occurrence. */
export function TmdbOverview({ item, showPosition = true }: TmdbOverviewProps) {
  const { t } = useTranslation('playlist');

  const isMovie = item.content_type === 'movies';
  const tmdb = isMovie ? item.movie : item.tvshow;
  const { season, episode } = seasonAndEpisode(item);
  const posterUrl = tmdb?.poster_path ? `https://image.tmdb.org/t/p/w342${tmdb.poster_path}` : null;

  return (
    <section className="dl-section">
      <h3 className="drawer-section-title">{t('drawer.tmdbSection')}</h3>
      {tmdb ? (
        <>
          <div className="occ-tmdb">
            {posterUrl && (
              <img src={posterUrl} alt={t('drawer.posterAlt', { title: tmdb.tmdb_title })} className="occ-poster" />
            )}
            <dl className="dl-facts occ-facts">
              {tmdb.genres && <div><dt>{t('drawer.genres')}</dt><dd>{tmdb.genres}</dd></div>}
              {isMovie && item.movie?.duration && (
                <div><dt>{t('drawer.duration')}</dt><dd>{t('drawer.durationMinutes', { count: item.movie.duration })}</dd></div>
              )}
              {showPosition && !isMovie && season !== undefined && (
                <div><dt>{t('drawer.position')}</dt><dd>{t('drawer.seasonEpisode', { season, episode })}</dd></div>
              )}
              <div><dt>{t('drawer.tmdbId')}</dt><dd className="tabular">{tmdb.tmdb_id}</dd></div>
            </dl>
          </div>
          {tmdb.overview && (
            <p className="occ-overview"><strong>{t('drawer.synopsis')}</strong> {tmdb.overview}</p>
          )}
          <TmdbLinks item={item} />
        </>
      ) : (
        <div className="arr-state occ-empty">{t('drawer.noTmdbAssociation', { type: item.content_type })}</div>
      )}
    </section>
  );
}

/** Where one occurrence came from in the M3U: provenance, kept quiet. */
export function OccurrenceOrigin({ item }: { item: PlaylistItem }) {
  const { t } = useTranslation('playlist');
  const rawLineTitleId = React.useId();
  const rawUrlTitleId = React.useId();
  const [copiedText, setCopiedText] = React.useState<'content' | 'url' | null>(null);

  const handleCopy = (text: string, type: 'content' | 'url') => {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedText(type);
      setTimeout(() => setCopiedText(null), 2000);
    });
  };

  return (
    <section className="dl-section occ-origin">
      <h3 className="sr-only">{t('drawer.m3uSection')}</h3>
      <dl className="occ-source">
        <div><dt>{t('drawer.originalName')}</dt><dd>{item.tvg_name}</dd></div>
        <div><dt>{t('drawer.originalCategory')}</dt><dd>{item.group_title}</dd></div>
      </dl>

      <details className="occ-raw">
        <summary>
          <ChevronRight size={14} aria-hidden="true" />
          {t('drawer.rawDataSection')}
        </summary>
        <div className="occ-raw-body">
          <p className="occ-raw-line">
            {t('drawer.m3uLineNumber')}{' · '}
            {item.line_number > 0
              ? <span className="tabular">{t('drawer.line', { number: item.line_number })}</span>
              : <span className="occ-muted">{t('drawer.unknownLegacyImport')}</span>}
          </p>

          <div className="occ-raw-head">
            <h4 id={rawLineTitleId}>{t('drawer.rawLineSection')}</h4>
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

          {item.line_url && (
            <>
              <div className="occ-raw-head">
                <h4 id={rawUrlTitleId}>{t('drawer.rawUrlSection')}</h4>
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
            </>
          )}
        </div>
      </details>
    </section>
  );
}

/**
 * The item-detail content (TMDB, pipeline, force-download, M3U provenance, raw line/URL).
 * Exported separately so it can be embedded without its own `Dialog.Root` (see mobile usage
 * in `RadarrSonarrTab`, where a second dialog/overlay must never be mounted).
 */
export function MediaOccurrenceDrawerBody({ item, onOpenOverride, onDismiss }: MediaOccurrenceDrawerBodyProps) {
  const { t } = useTranslation('playlist');
  const isMovie = item.content_type === 'movies';
  const tmdb = isMovie ? item.movie : item.tvshow;
  const { season, episode } = seasonAndEpisode(item);
  const title = tmdb?.tmdb_title || item.tvg_name;

  return (
    <div className="dl-drawer-body">
      <div className="arr-hero" data-ink={inkIndex(title)}>
        <h3>{title}</h3>
        <span className="dl-hero-meta">
          {tmdb?.tmdb_year ? <span className="tabular">{tmdb.tmdb_year}</span> : null}
          <span className="occ-type">{item.content_type}</span>
          {!isMovie && season !== undefined && (
            <span>{t('drawer.seasonEpisode', { season, episode })}</span>
          )}
        </span>
      </div>

      <OccurrenceStatus item={item} onOpenOverride={onOpenOverride} onDismiss={onDismiss} />
      <TmdbOverview item={item} />
      <OccurrenceOrigin item={item} />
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
  /** Adds a "Not interested" action to the details; see MediaOccurrenceDrawerBody. */
  onDismiss?: (item: PlaylistItem) => void;
}

export function MediaOccurrenceDrawer({
  item,
  onOpenChange,
  contentClassName = 'drawer-content',
  withOverlay = true,
  modal = true,
  onOpenOverride,
  onDismiss,
}: MediaOccurrenceDrawerProps) {
  const { t } = useTranslation('playlist');

  return (
    <Dialog.Root open={!!item} onOpenChange={onOpenChange} modal={modal}>
      <Dialog.Portal>
        {withOverlay && <Dialog.Overlay className="drawer-overlay" />}
        <Dialog.Content className={contentClassName}>
          <div className="dl-drawer-head">
            <Dialog.Title className="dl-drawer-title">{t('drawer.title')}</Dialog.Title>
            <Dialog.Close className="btn-secondary dl-drawer-close">{t('drawer.close')}</Dialog.Close>
          </div>

          <Dialog.Description className="sr-only">{t('drawer.description')}</Dialog.Description>

          {item && <MediaOccurrenceDrawerBody key={item.id} item={item} onOpenOverride={onOpenOverride} onDismiss={onDismiss} />}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
