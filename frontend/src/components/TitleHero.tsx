import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { HeroWork } from '../types';
import { useItemRatings, useTitleRatings } from '../hooks/useItemRatings';
import { usePosterUrl } from '../hooks/usePosterUrl';
import { useSeerrUrl } from '../hooks/useSeerrUrl';
import { inkIndex } from '../utils/playlistCards';
import { seerrTitleUrl } from '../utils/seerr';
import { RatingsBadges } from './RatingsBadges';
import { ExternalLinks } from './ExternalLinks';

/** Ratings and external pages of the movie or series behind an occurrence. */
function TmdbLinks({ item }: { item: HeroWork }) {
  const isMovie = item.content_type === 'movies';
  const tmdb = isMovie ? item.movie : item.tvshow;

  // Ratings are requested only for a known movie or TV show, and load in the
  // background: nothing else waits for them. A title the playlist holds no item
  // of is asked for by its TMDB id.
  const hasItem = item.id !== undefined;
  const byItem = useItemRatings(item.id ?? 0, !!tmdb && hasItem);
  const byTitle = useTitleRatings(isMovie ? 'movie' : 'tv', tmdb?.tmdb_id, !hasItem);
  const { ratings, loading } = hasItem ? byItem : byTitle;
  const seerrAddress = useSeerrUrl(!!tmdb?.tmdb_id);

  if (!tmdb) return null;

  const tmdbUrl = tmdb.tmdb_id ? `https://www.themoviedb.org/${isMovie ? 'movie' : 'tv'}/${tmdb.tmdb_id}` : null;
  const imdbUrl = tmdb.imdb_id ? `https://www.imdb.com/title/${tmdb.imdb_id}` : null;
  const tvdbUrl = tmdb.tvdb_id ? `https://thetvdb.com/?tab=series&id=${tmdb.tvdb_id}` : null;
  const seerrUrl = seerrTitleUrl(seerrAddress, isMovie ? 'movie' : 'tv', tmdb.tmdb_id);

  return (
    <div className="media-links-row">
      <RatingsBadges ratings={ratings} loading={loading} tmdbUrl={tmdbUrl} />
      <ExternalLinks imdbUrl={imdbUrl} tvdbUrl={tvdbUrl} seerrUrl={seerrUrl} />
    </div>
  );
}

interface WorkSummaryProps {
  year?: number;
  season?: number;
  episode?: number;
  /** In minutes. */
  duration?: number;
}

/** The facts under the title of a single file: year, then episode or duration. */
export function WorkSummary({ year, season, episode, duration }: WorkSummaryProps) {
  const { t } = useTranslation('playlist');

  return (
    <>
      {year ? <span className="tabular">{year}</span> : null}
      {season != null && episode != null && (
        <span className="tabular">{t('drawer.seasonEpisode', { season, episode })}</span>
      )}
      {duration ? <span className="tabular">{t('drawer.durationMinutes', { count: duration })}</span> : null}
    </>
  );
}

interface TitleHeroProps {
  title: string;
  posterPath: string | undefined;
  /** Image to ask for when there is no poster path. */
  posterFallbackUrl?: string;
  /** The item that describes the work; without a TMDB match nothing is told of it. */
  item?: HeroWork;
  /** The line under the title. */
  children: ReactNode;
}

/**
 * Head of a detail panel: the whole presentation of the work, over its own
 * blurred poster, or over its ink when there is none.
 */
export function TitleHero({ title, posterPath, posterFallbackUrl, item, children }: TitleHeroProps) {
  const { t } = useTranslation('playlist');
  const [posterUrl, onPosterError] = usePosterUrl(posterPath, posterFallbackUrl);
  const tmdb = item?.content_type === 'movies' ? item.movie : item?.tvshow;

  return (
    // The frame is the width the hero's layout answers to, in any panel.
    <div className="title-hero-frame">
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
          <div className="title-panel-summary">{children}</div>
        </div>
        {item && tmdb && (
          <div className="title-panel-about" key={item.id ?? title}>
            {tmdb.genres && <p className="title-panel-genres">{tmdb.genres}</p>}
            {tmdb.overview && <p className="title-panel-overview">{tmdb.overview}</p>}
            <div className="title-panel-foot">
              <TmdbLinks item={item} />
              <span className="title-panel-ref tabular">{t('drawer.tmdbId')} {tmdb.tmdb_id}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
