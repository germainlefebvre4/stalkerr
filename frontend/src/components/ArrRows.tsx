import { ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { RadarrMovieListItem, SonarrSeriesListItem } from '../types';
import { FichierChip, MatchChip, SuiviChip } from './ArrChips';
import { PosterSlab } from './PosterSlab';
import { seriesPosterLookupUrl } from '../hooks/usePosterUrl';

interface ListHeaderProps {
  playlistLabel: string;
}

// Column captions for the wide layout. Hidden from assistive tech: each cell
// already carries its own text, and the narrow layout drops the header.
export function ArrListHeader({ playlistLabel }: ListHeaderProps) {
  const { t } = useTranslation('radarrSonarr');
  return (
    <div className="arr-row arr-row--header" aria-hidden="true">
      <span />
      <span>{t('films.table.title')}</span>
      <span>{t('films.table.suivi')}</span>
      <span>{t('films.table.fichier')}</span>
      <span>{playlistLabel}</span>
      <span />
    </div>
  );
}

function Title({ title, year }: { title: string; year: number }) {
  return (
    <span className="arr-row-title">
      <b>{title}</b>
      <small className="tabular">{year}</small>
    </span>
  );
}

export function MovieRow({ item, onOpen }: { item: RadarrMovieListItem; onOpen: () => void }) {
  const { t } = useTranslation('radarrSonarr');
  const matchChip = (
    <MatchChip matched={item.matched} matchedLabel={t('films.badge.matched')} unmatchedLabel={t('films.badge.unmatched')} />
  );
  return (
    <li>
      <button type="button" className="arr-row" onClick={onOpen}>
        <PosterSlab title={item.title} posterPath={item.poster_path} retryKey={item} />
        <Title title={item.title} year={item.year} />
        <span className="arr-cells">
          <span className="arr-cell arr-cell--suivi"><SuiviChip monitored={item.monitored} /></span>
          <span className="arr-cell arr-cell--fichier"><FichierChip state={item.file_state} monitored={item.monitored} /></span>
          <span className="arr-cell arr-cell--playlist">
            {matchChip}
            {item.matched && <span className="arr-occ tabular">{t('occurrencesShort', { count: item.occurrence_count })}</span>}
          </span>
        </span>
        <ChevronRight size={16} className="arr-chevron" aria-hidden="true" />
      </button>
    </li>
  );
}

export function SeriesRow({ item, onOpen }: { item: SonarrSeriesListItem; onOpen: () => void }) {
  const { t } = useTranslation('radarrSonarr');
  const share = item.monitored_count > 0 ? Math.round((item.matched_count / item.monitored_count) * 100) : 0;
  return (
    <li>
      <button type="button" className="arr-row" onClick={onOpen}>
        <PosterSlab
          title={item.title}
          posterPath={item.poster_path}
          posterFallbackUrl={seriesPosterLookupUrl(item.tvdb_id)}
          retryKey={item}
          className="is-stacked"
        />
        <Title title={item.title} year={item.year} />
        <span className="arr-cells">
          <span className="arr-cell arr-cell--suivi"><SuiviChip monitored={item.monitored} /></span>
          <span className="arr-cell arr-cell--fichier">
            <FichierChip state={item.file_state} monitored={item.monitored} counts={{ files: item.episode_file_count, aired: item.episode_count }} />
          </span>
          <span className="arr-cell arr-cell--playlist arr-cell--progress">
            <span className="tabular arr-progress-text">
              {t('series.matchedEpisodes', { matched: item.matched_count, monitored: item.monitored_count })}
              {' · '}
              {t('occurrencesShort', { count: item.occurrence_count })}
            </span>
            <span className="arr-progress" aria-hidden="true"><i style={{ width: `${share}%` }} /></span>
          </span>
        </span>
        <ChevronRight size={16} className="arr-chevron" aria-hidden="true" />
      </button>
    </li>
  );
}
