import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { PlaylistItem } from '../types';
import { useItemRatings } from '../hooks/useItemRatings';
import { usePosterUrl } from '../hooks/usePosterUrl';
import { inkIndex } from '../utils/playlistCards';
import { RatingsBadges } from './RatingsBadges';
import { ExternalLinks } from './ExternalLinks';

/** Ratings and external pages of the movie or series behind an occurrence. */
function TmdbLinks({ item }: { item: PlaylistItem }) {
  const isMovie = item.content_type === 'movies';
  const tmdb = isMovie ? item.movie : item.tvshow;

  // Ratings are requested only for an item matched to a movie or TV show, and
  // load in the background: nothing else waits for them.
  const { ratings, loading } = useItemRatings(item.id, !!tmdb);

  if (!tmdb) return null;

  const tmdbUrl = tmdb.tmdb_id ? `https://www.themoviedb.org/${isMovie ? 'movie' : 'tv'}/${tmdb.tmdb_id}` : null;
  const imdbUrl = tmdb.imdb_id ? `https://www.imdb.com/title/${tmdb.imdb_id}` : null;
  const tvdbUrl = tmdb.tvdb_id ? `https://thetvdb.com/?tab=series&id=${tmdb.tvdb_id}` : null;

  return (
    <div className="media-links-row">
      <RatingsBadges ratings={ratings} loading={loading} tmdbUrl={tmdbUrl} />
      <ExternalLinks imdbUrl={imdbUrl} tvdbUrl={tvdbUrl} />
    </div>
  );
}

interface TitleHeroProps {
  title: string;
  posterPath: string | undefined;
  /** The item that describes the work; without a TMDB match nothing is told of it. */
  item?: PlaylistItem;
  /** The line under the title. */
  children: ReactNode;
}

/**
 * Head of a detail panel: the whole presentation of the work, over its own
 * blurred poster, or over its ink when there is none.
 */
export function TitleHero({ title, posterPath, item, children }: TitleHeroProps) {
  const { t } = useTranslation('playlist');
  const [posterUrl, onPosterError] = usePosterUrl(posterPath);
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
          <div className="title-panel-about" key={item.id}>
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
