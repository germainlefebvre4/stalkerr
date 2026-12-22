import { useTranslation } from 'react-i18next';
import { usePosterUrl } from '../hooks/usePosterUrl';
import { CardPoster } from './CardPoster';
import { StatusBadge } from './StatusBadge';
import { seriesBadgeLabel } from '../utils/playlistCards';
import { downloadedShare, inkIndex, seasonRangeLabel } from '../utils/playlistCards';
import type { MediaGroupItem } from '../types';

interface SeriesCardProps {
  group: MediaGroupItem;
  title: string;
  onOpen: () => void;
  selected?: boolean;
}

// A group of processed titles drawn as stacked (offset) layers.
export function SeriesCard({ group, title, onOpen, selected }: SeriesCardProps) {
  const { t } = useTranslation('playlist');
  const badge = seriesBadgeLabel(t, group);
  const count = group.item_count ?? 0;
  const season = seasonRangeLabel(group.season_start, group.season_end);
  const share = downloadedShare(group);
  const [posterUrl, onPosterError] = usePosterUrl(group.poster_path);
  const meta = [t('cards.episodes', { count }), season].filter(Boolean).join(' · ');

  return (
    <button
      type="button"
      className={posterUrl ? 'title-card is-stacked has-poster' : 'title-card is-stacked'}
      data-ink={inkIndex(title)}
      data-selected={selected ? 'true' : undefined}
      aria-label={badge
        ? t('cards.seriesAria', { title, count, state: badge.label })
        : t('cards.seriesAriaNoState', { title, count })}
      onClick={onOpen}
    >
      {posterUrl && <CardPoster url={posterUrl} onError={onPosterError} />}
      {badge && (
        <span className="title-card-top">
          <StatusBadge kind={badge.kind} label={badge.label} />
        </span>
      )}
      <span className="title-card-body">
        <span className="title-card-title">{title}</span>
        <span className="title-card-meta tabular">{meta}</span>
      </span>
      {share !== null && (
        <span
          className="title-card-progress"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={count}
          aria-valuenow={group.state_counts?.downloaded ?? 0}
          aria-label={t('cards.progress', { done: group.state_counts?.downloaded ?? 0, total: count })}
        >
          <i style={{ width: `${Math.round(share * 100)}%` }} />
        </span>
      )}
    </button>
  );
}
