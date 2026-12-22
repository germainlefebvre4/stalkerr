import { useTranslation } from 'react-i18next';
import { usePosterUrl } from '../hooks/usePosterUrl';
import { CardPoster } from './CardPoster';
import { StatusBadge } from './StatusBadge';
import { inkIndex, stateBadge } from '../utils/playlistCards';
import { formatClock } from '../utils/date';

export interface TitleCardModel {
  key: string;
  title: string;
  /** Episode label or year, e.g. "S04E09" or "2014". */
  meta: string;
  /** ISO timestamp of the item's processing. */
  timestamp: string;
  state: string;
  percent?: number;
  /** TMDB poster path; without it the card shows its ink. */
  posterPath?: string;
}

interface TitleCardProps {
  model: TitleCardModel;
  onOpen: () => void;
  selected?: boolean;
}

// The TMDB poster, over an ink picked from the title that shows when there is none. No M3U group.
export function TitleCard({ model, onOpen, selected }: TitleCardProps) {
  const { t, i18n } = useTranslation('playlist');
  const badge = stateBadge(model.state);
  const stateLabel = t(`cards.badge.${badge.labelKey}`);
  const [posterUrl, onPosterError] = usePosterUrl(model.posterPath);

  return (
    <button
      type="button"
      className={posterUrl ? 'title-card has-poster' : 'title-card'}
      data-ink={inkIndex(model.title)}
      data-selected={selected ? 'true' : undefined}
      aria-label={t('cards.itemAria', { title: model.title, meta: model.meta, state: stateLabel })}
      onClick={onOpen}
    >
      {posterUrl && <CardPoster url={posterUrl} onError={onPosterError} />}
      <span className="title-card-top">
        <StatusBadge kind={badge.kind} label={stateLabel} percent={model.percent} />
        <span className="title-card-time tabular">{formatClock(model.timestamp, i18n.language)}</span>
      </span>
      <span className="title-card-body">
        <span className="title-card-title">{model.title}</span>
        {model.meta && <span className="title-card-meta tabular">{model.meta}</span>}
      </span>
    </button>
  );
}
