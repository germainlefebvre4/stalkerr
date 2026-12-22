import { useEffect, useId, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { api } from '../services/api';
import type { MediaGroupItem, PlaylistItem } from '../types';
import { StatusBadge } from './StatusBadge';
import { OccurrenceActions, OccurrenceRecord, TmdbLinks, TmdbOverview } from './MediaOccurrenceDrawer';
import { formatClock } from '../utils/date';
import { usePosterUrl } from '../hooks/usePosterUrl';
import { aggregateBadge, episodeLabel, groupKey, inkIndex, seasonRangeLabel, seriesBadgeLabel, stateBadge } from '../utils/playlistCards';

// One request for the latest run's occurrences; a run with more than this many
// of one title is far beyond what the household's playlists produce.
const OCCURRENCES_LIMIT = 100;

const RESOLUTION = /\b(2160p|1080p|720p|480p|4K)\b/i;

type OpenOverride = (item: PlaylistItem, onSuccess?: () => void) => void;

interface TitlePanelProps {
  group: MediaGroupItem | null;
  title: string;
  onClose: () => void;
  onOpenOverride: OpenOverride;
  /** Element to give focus back to when the panel is dismissed. */
  returnFocusTo: HTMLElement | null;
}

// Side panel (bottom sheet on mobile) for one movie or series: the work first,
// then what the latest run brought of it (episodes, or the movie's files).
export function TitlePanel({ group, title, onClose, onOpenOverride, returnFocusTo }: TitlePanelProps) {
  const { t } = useTranslation('playlist');
  const kind = group?.type === 'movie' ? 'movie' : group?.type === 'tvshow' ? 'series' : 'unmatched';

  return (
    <Dialog.Root open={!!group} onOpenChange={open => { if (!open) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="drawer-overlay" />
        <Dialog.Content
          className="title-panel"
          onCloseAutoFocus={event => {
            event.preventDefault();
            returnFocusTo?.focus();
          }}
        >
          <div className="dl-drawer-head">
            <Dialog.Title className="dl-drawer-title">{t(`titlePanel.heading.${kind}`)}</Dialog.Title>
            <Dialog.Close className="btn-secondary dl-drawer-close">{t('titlePanel.close')}</Dialog.Close>
          </div>
          <Dialog.Description className="sr-only">{t(`titlePanel.description.${kind}`)}</Dialog.Description>

          {group && (
            <TitlePanelBody key={groupKey(group)} group={group} title={title} onOpenOverride={onOpenOverride} />
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

interface TitlePanelBodyProps {
  group: MediaGroupItem;
  title: string;
  onOpenOverride: OpenOverride;
}

function TitlePanelBody({ group, title, onOpenOverride }: TitlePanelBodyProps) {
  const { t } = useTranslation('playlist');
  const [items, setItems] = useState<PlaylistItem[]>([]);
  const [loading, setLoading] = useState(true);
  // `undefined` until the user chooses: a lone row then starts open.
  const [chosenId, setChosenId] = useState<number | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    // Deferred a tick, like the other effects that fetch on open.
    void Promise.resolve().then(() => {
      if (cancelled) return;
      return api.getGroupItems(group, 1, OCCURRENCES_LIMIT)
        .then(data => { if (!cancelled) setItems(data.data || []); })
        .catch(() => { if (!cancelled) setItems([]); })
        .finally(() => { if (!cancelled) setLoading(false); });
    });
    return () => { cancelled = true; };
  }, [group]);

  const handleOpenOverride = (item: PlaylistItem) => {
    onOpenOverride(item, () => {
      api.getItem(item.id)
        .then(fresh => setItems(current => current.map(other => other.id === fresh.id ? fresh : other)))
        .catch(() => {});
    });
  };

  const isMovie = group.type === 'movie';
  const isMatched = isMovie || group.type === 'tvshow';
  // Unmatched groups gather unrelated titles, so no single item describes them.
  const described = isMatched ? items.find(item => item.movie || item.tvshow) ?? items[0] : undefined;
  const singleFile = isMovie && items.length === 1;
  const openId = chosenId === undefined ? (items.length === 1 ? items[0].id : null) : chosenId;

  const count = group.item_count ?? 0;
  const done = group.state_counts?.downloaded ?? 0;
  const aggregate = aggregateBadge(group.state_counts);
  const badge = isMovie
    ? aggregate && { kind: aggregate.kind, label: t(`cards.badge.${aggregate.labelKey}`) }
    : seriesBadgeLabel(t, group);
  const season = seasonRangeLabel(group.season_start, group.season_end);
  const year = group.year ?? described?.movie?.tmdb_year ?? described?.tvshow?.tmdb_year;
  const [posterUrl, onPosterError] = usePosterUrl(
    group.poster_path ?? described?.movie?.poster_path ?? described?.tvshow?.poster_path,
  );
  const tmdb = described?.content_type === 'movies' ? described.movie : described?.tvshow;
  const section = isMovie ? (singleFile ? 'file' : 'files') : isMatched ? 'episodes' : 'items';

  return (
    <div className="dl-drawer-body">
      <div className={`title-panel-hero${posterUrl ? ' has-poster' : ''}`} data-ink={inkIndex(title)}>
        {posterUrl && (
          <>
            {/* The poster again, blurred: a backdrop that always matches it. */}
            <img className="title-panel-ambient" src={posterUrl} alt="" referrerPolicy="no-referrer" />
            <img
              className="title-panel-poster"
              src={posterUrl}
              alt={t('drawer.posterAlt', { title })}
              referrerPolicy="no-referrer"
              onError={onPosterError}
            />
          </>
        )}
        <div className="title-panel-heading">
          <h2>{title}</h2>
          <div className="title-panel-summary">
            {year ? <span className="tabular">{year}</span> : null}
            {season && <span className="tabular">{season}</span>}
            {!isMovie && <span className="tabular">{t('titlePanel.downloadedCount', { done, total: count })}</span>}
            {badge && <StatusBadge kind={badge.kind} label={badge.label} />}
          </div>
        </div>
        {described && tmdb && (
          <div className="title-panel-about" key={described.id}>
            {tmdb.genres && <p className="title-panel-genres">{tmdb.genres}</p>}
            {tmdb.overview && <p className="title-panel-overview">{tmdb.overview}</p>}
            <div className="title-panel-foot">
              <TmdbLinks item={described} />
              <span className="title-panel-ref tabular">{t('drawer.tmdbId')} {tmdb.tmdb_id}</span>
            </div>
          </div>
        )}
      </div>

      {/* Says there is no TMDB association, when there is none. */}
      {described && !tmdb && <TmdbOverview key={described.id} item={described} showPosition={false} />}

      <section className="dl-section">
        <h3 className="drawer-section-title">{t(`titlePanel.section.${section}`)}</h3>
        {loading ? (
          <p className="control-hint">{t('titlePanel.loading')}</p>
        ) : items.length === 0 ? (
          <p className="control-hint">{t('titlePanel.empty')}</p>
        ) : singleFile ? (
          <div className="dl-drawer-body">
            <OccurrenceActions item={items[0]} onOpenOverride={handleOpenOverride} />
            <OccurrenceRecord item={items[0]} />
          </div>
        ) : (
          <ul className="episode-list">
            {items.map(item => (
              <OccurrenceRow
                key={item.id}
                item={item}
                open={openId === item.id}
                onToggle={() => setChosenId(openId === item.id ? null : item.id)}
                onOpenOverride={handleOpenOverride}
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

interface OccurrenceRowProps {
  item: PlaylistItem;
  open: boolean;
  onToggle: () => void;
  onOpenOverride: (item: PlaylistItem) => void;
}

// One episode (or movie file): a disclosure whose details stay in the panel.
function OccurrenceRow({ item, open, onToggle, onOpenOverride }: OccurrenceRowProps) {
  const { t, i18n } = useTranslation('playlist');
  const detailId = useId();
  const info = stateBadge(item.state);
  const resolution = RESOLUTION.exec(item.tvg_name)?.[1];

  return (
    <li className={`episode-item${open ? ' is-open' : ''}`}>
      <button
        type="button"
        className="episode-button"
        aria-expanded={open}
        aria-controls={open ? detailId : undefined}
        onClick={onToggle}
      >
        <ChevronRight size={14} className={`row-chevron${open ? ' is-open' : ''}`} aria-hidden="true" />
        <span className="episode-label tabular">{episodeLabel(item) ?? item.tvg_name}</span>
        {resolution && <span className="episode-time tabular">{resolution}</span>}
        <span className="episode-time tabular">{formatClock(item.created_at, i18n.language)}</span>
        {info && <StatusBadge kind={info.kind} label={t(`cards.badge.${info.labelKey}`)} />}
      </button>
      {open && (
        <div className="episode-detail dl-drawer-body" id={detailId}>
          <OccurrenceActions item={item} onOpenOverride={onOpenOverride} />
          <OccurrenceRecord item={item} />
        </div>
      )}
    </li>
  );
}
