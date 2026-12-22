import React from 'react';
import { Clapperboard, EyeOff, Tv } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { SuggestionEntry } from '../types';
import { PosterSlab } from './PosterSlab';

export interface SuggestionCardProps {
  entry: SuggestionEntry;
  onOpen: (entry: SuggestionEntry) => void;
  /** Dismisses the title ("Not interested"). */
  onDismiss: (entry: SuggestionEntry) => void;
  /** True while the dismissal of this title is being sent: the button is then inert. */
  dismissing?: boolean;
  /** Position in the ranked list. Absent when the order is not a ranking (Discoveries, the zone). */
  rank?: number;
}

/**
 * One suggested title, as a row: the TMDB poster (a slab in the title's ink,
 * with the media type, when there is none), the rank when the list is ranked,
 * the title with its type and genres,
 * and the score. The row is a container: its activatable area (a keyboard-
 * activatable element, not a link) opens the existing item details, and a
 * separate "Not interested" button, a sibling of that area, dismisses the title
 * without opening anything. A role="button" element must not contain another
 * button, hence the two siblings. It offers no download control.
 */
export function SuggestionCard({ entry, onOpen, onDismiss, dismissing = false, rank }: SuggestionCardProps) {
  const { t, i18n } = useTranslation('suggestions');
  const media = entry.item.movie ?? entry.item.tvshow;
  const title = media?.tmdb_title || entry.item.tvg_name;
  const year = media && media.tmdb_year > 0 ? media.tmdb_year : null;
  const genres = media?.genres?.trim();
  const TypeIcon = entry.media_type === 'movie' ? Clapperboard : Tv;

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onOpen(entry);
    }
  };

  return (
    <div className="suggestion-card" data-media-type={entry.media_type}>
      <div
        role="button"
        tabIndex={0}
        className="suggestion-card-activate"
        onClick={() => onOpen(entry)}
        onKeyDown={handleKeyDown}
      >
        <PosterSlab title={title} posterPath={media?.poster_path} className="suggestion-card-slab">
          {rank !== undefined ? <span className="suggestion-card-rank tabular">{rank}</span> : <TypeIcon size={20} />}
        </PosterSlab>
        <div className="suggestion-card-main">
          <div className="suggestion-card-title-row">
            <span className="suggestion-card-title">{title}</span>
            {year !== null && <span className="suggestion-card-year tabular">({year})</span>}
            {rank !== undefined && <span className="sr-only">{t('card.rank', { rank })}</span>}
          </div>
          <div className="suggestion-card-meta">
            <span className="badge badge-neutral">{t(entry.media_type === 'movie' ? 'card.movie' : 'card.tv')}</span>
            {genres && <span className="suggestion-card-genres">{genres}</span>}
          </div>
        </div>
        <div className="suggestion-card-score">
          <div className="suggestion-card-score-line">
            <span className="suggestion-card-score-value tabular">{t('card.score', { score: entry.score })}</span>
            <span className="suggestion-card-votes tabular">
              {t('card.votes', { count: entry.votes, formattedCount: new Intl.NumberFormat(i18n.language).format(entry.votes) })}
            </span>
          </div>
          <meter className="suggestion-card-meter" min={0} max={100} value={entry.score} aria-hidden="true" />
        </div>
      </div>
      <button
        type="button"
        className="suggestion-card-dismiss"
        aria-label={t('card.dismissLabel', { title })}
        title={t('card.dismiss')}
        disabled={dismissing}
        onClick={() => onDismiss(entry)}
      >
        <EyeOff size={16} aria-hidden="true" />
        <span className="sr-only">{t('card.dismiss')}</span>
      </button>
    </div>
  );
}
