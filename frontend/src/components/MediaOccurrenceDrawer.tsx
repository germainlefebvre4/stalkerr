import React from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useTranslation } from 'react-i18next';
import { PlaylistItem } from '../types';
import { formatDate } from '../utils/date';
import { api, ApiError } from '../services/api';
import { Check, ChevronRight, Copy } from 'lucide-react';
import { stateBadge } from '../utils/playlistCards';
import { TitleHero, WorkSummary } from './TitleHero';
import { StatusBadge } from './StatusBadge';
import { useBackToClose } from '../hooks/useBackToClose';

interface MediaOccurrenceDrawerBodyProps {
  item: PlaylistItem;
  onOpenOverride?: (item: PlaylistItem) => void;
  /**
   * Offers a "Not interested" action. Only the Suggestions tab passes it: the
   * item is then open from a suggestion, and dismissing it is meaningful.
   */
  onDismiss?: (item: PlaylistItem) => void;
  /**
   * Radarr/Sonarr has no file for this movie or episode, so a downloaded
   * occurrence may be downloaded again. Only the Arr-Suite tab knows it.
   */
  arrFileMissing?: boolean;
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
export function OccurrenceStatus({ item, onOpenOverride, onDismiss, arrFileMissing }: MediaOccurrenceDrawerBodyProps) {
  const { t, i18n } = useTranslation('playlist');
  const { t: tSuggestions } = useTranslation('suggestions');
  const [forceDownloadStatus, setForceDownloadStatus] = React.useState<'idle' | 'loading' | 'queued' | 'error'>('idle');
  const [forceDownloadError, setForceDownloadError] = React.useState<string | null>(null);

  const matched = !!(item.movie || item.tvshow);
  // Nothing left to force once the file is here or on its way: the state says so.
  // Unless Radarr/Sonarr has no file: it was deleted or never imported.
  const lost = item.state === 'downloaded' && !!arrFileMissing;
  const handled = item.state === 'downloading' || (item.state === 'downloaded' && !lost);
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
      {lost && forceDownloadStatus !== 'queued' && (
        <span className="dl-note">
          {t('drawer.forceDownload.fileMissing', { service: item.content_type === 'movies' ? 'Radarr' : 'Sonarr' })}
        </span>
      )}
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

/** Says an occurrence has no TMDB association, so nothing describes the work. */
export function TmdbMissing({ item }: { item: PlaylistItem }) {
  const { t } = useTranslation('playlist');

  return (
    <section className="dl-section">
      <h3 className="drawer-section-title">{t('drawer.tmdbSection')}</h3>
      <div className="arr-state occ-empty">{t('drawer.noTmdbAssociation', { type: item.content_type })}</div>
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
 * The item-detail content, in the order of the title panel: the work, then the
 * file (state, actions, M3U provenance). Exported separately so it can be
 * embedded without its own `Dialog.Root` (see mobile usage in
 * `RadarrSonarrTab`, where a second dialog/overlay must never be mounted).
 */
export function MediaOccurrenceDrawerBody({ item, onOpenOverride, onDismiss, arrFileMissing }: MediaOccurrenceDrawerBodyProps) {
  const { t } = useTranslation('playlist');
  const isMovie = item.content_type === 'movies';
  const tmdb = isMovie ? item.movie : item.tvshow;
  const { season, episode } = seasonAndEpisode(item);
  const title = tmdb?.tmdb_title || item.tvg_name;

  return (
    <div className="dl-drawer-body">
      <TitleHero title={title} posterPath={tmdb?.poster_path} item={item}>
        <WorkSummary
          year={tmdb?.tmdb_year}
          season={isMovie ? undefined : season}
          episode={isMovie ? undefined : episode}
          duration={isMovie ? item.movie?.duration : undefined}
        />
      </TitleHero>

      {!tmdb && <TmdbMissing item={item} />}

      <section className="dl-section">
        <h3 className="drawer-section-title">{t('drawer.fileSection')}</h3>
        <div className="dl-drawer-body">
          <OccurrenceStatus item={item} onOpenOverride={onOpenOverride} onDismiss={onDismiss} arrFileMissing={arrFileMissing} />
          <OccurrenceOrigin item={item} />
        </div>
      </section>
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
  arrFileMissing?: boolean;
}

export function MediaOccurrenceDrawer({
  item,
  onOpenChange,
  contentClassName = 'drawer-content',
  withOverlay = true,
  modal = true,
  onOpenOverride,
  onDismiss,
  arrFileMissing,
}: MediaOccurrenceDrawerProps) {
  const { t } = useTranslation('playlist');
  useBackToClose(!!item, () => onOpenChange(false));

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

          {item && (
            <MediaOccurrenceDrawerBody
              key={item.id}
              item={item}
              onOpenOverride={onOpenOverride}
              onDismiss={onDismiss}
              arrFileMissing={arrFileMissing}
            />
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
