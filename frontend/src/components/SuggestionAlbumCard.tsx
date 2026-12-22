import { EyeOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { usePosterUrl } from '../hooks/usePosterUrl';
import { inkIndex } from '../utils/playlistCards';
import { CardPoster } from './CardPoster';
import type { SuggestionCardProps } from './SuggestionCard';

/**
 * One suggested title, as a poster: the Playlist's title card (poster over the
 * title's ink, series stacked) with the score, and "Not interested" as a sibling
 * button in the corner. Type, genres, votes and rank stay in the details panel
 * and the list view; type and rank are still part of the card's accessible name.
 */
export function SuggestionAlbumCard({ entry, onOpen, onDismiss, dismissing = false, rank }: SuggestionCardProps) {
  const { t } = useTranslation('suggestions');
  const media = entry.item.movie ?? entry.item.tvshow;
  const title = media?.tmdb_title || entry.item.tvg_name;
  const year = media && media.tmdb_year > 0 ? media.tmdb_year : null;
  const [posterUrl, onPosterError] = usePosterUrl(media?.poster_path);

  const label = [
    year !== null ? `${title} (${year})` : title,
    t(entry.media_type === 'movie' ? 'card.movie' : 'card.tv'),
    t('card.scoreLabel', { score: entry.score }),
    ...(rank !== undefined ? [t('card.rank', { rank })] : []),
  ].join(', ');

  const cardClass = [
    'title-card',
    posterUrl && 'has-poster',
    entry.media_type === 'tv' && 'is-stacked',
  ].filter(Boolean).join(' ');

  return (
    <div className="suggestion-album-card" data-media-type={entry.media_type}>
      <button
        type="button"
        className={cardClass}
        data-ink={inkIndex(title)}
        aria-label={label}
        onClick={() => onOpen(entry)}
      >
        {posterUrl && <CardPoster url={posterUrl} onError={onPosterError} />}
        <span className="title-card-top">
          <span className="suggestion-album-score tabular">{t('card.score', { score: entry.score })}</span>
        </span>
        <span className="title-card-body">
          <span className="title-card-title">{title}</span>
          {year !== null && <span className="title-card-meta tabular">{year}</span>}
        </span>
      </button>
      <button
        type="button"
        className="suggestion-album-dismiss"
        aria-label={t('card.dismissLabel', { title })}
        title={t('card.dismiss')}
        disabled={dismissing}
        onClick={() => onDismiss(entry)}
      >
        <EyeOff size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
