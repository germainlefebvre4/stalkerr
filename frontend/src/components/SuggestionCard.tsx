import React from 'react';
import { useTranslation } from 'react-i18next';
import { SuggestionEntry } from '../types';

interface SuggestionCardProps {
  entry: SuggestionEntry;
  onOpen: (entry: SuggestionEntry) => void;
}

/**
 * One suggested title. A keyboard-activatable element (not a link) that opens
 * the existing item details; it deliberately shows no poster and offers no
 * download control of its own.
 */
export function SuggestionCard({ entry, onOpen }: SuggestionCardProps) {
  const { t, i18n } = useTranslation('suggestions');
  const media = entry.item.movie ?? entry.item.tvshow;
  const title = media?.tmdb_title || entry.item.tvg_name;
  const year = media && media.tmdb_year > 0 ? media.tmdb_year : null;
  const genres = media?.genres?.trim();

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onOpen(entry);
    }
  };

  return (
    <div
      role="button"
      tabIndex={0}
      className="suggestion-card"
      data-media-type={entry.media_type}
      onClick={() => onOpen(entry)}
      onKeyDown={handleKeyDown}
    >
      <div className="suggestion-card-main">
        <div className="suggestion-card-title-row">
          <span className="suggestion-card-title">{title}</span>
          {year !== null && <span className="suggestion-card-year">({year})</span>}
        </div>
        <div className="suggestion-card-meta">
          <span className="badge badge-neutral">{t(entry.media_type === 'movie' ? 'card.movie' : 'card.tv')}</span>
          {genres && <span className="suggestion-card-genres">{genres}</span>}
        </div>
      </div>
      <div className="suggestion-card-score">
        <span className="suggestion-card-score-value">{t('card.score', { score: entry.score })}</span>
        <span className="suggestion-card-votes">
          {t('card.votes', { count: entry.votes, formattedCount: new Intl.NumberFormat(i18n.language).format(entry.votes) })}
        </span>
      </div>
    </div>
  );
}
