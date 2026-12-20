import { useTranslation } from 'react-i18next';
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
}

interface TitleCardProps {
  model: TitleCardModel;
  onOpen: () => void;
  selected?: boolean;
}

// A typographic card: ink picked from the title, no image, no M3U group.
export function TitleCard({ model, onOpen, selected }: TitleCardProps) {
  const { t, i18n } = useTranslation('playlist');
  const badge = stateBadge(model.state);
  const stateLabel = t(`cards.badge.${badge.labelKey}`);

  return (
    <button
      type="button"
      className="title-card"
      data-ink={inkIndex(model.title)}
      data-selected={selected ? 'true' : undefined}
      aria-label={t('cards.itemAria', { title: model.title, meta: model.meta, state: stateLabel })}
      onClick={onOpen}
    >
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
