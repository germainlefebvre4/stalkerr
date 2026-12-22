import { usePosterUrl } from '../hooks/usePosterUrl';
import { inkIndex } from '../utils/playlistCards';

interface PosterSlabProps {
  title: string;
  /** TMDB poster path; without it, or if it fails to load, the slab shows its ink. */
  posterPath?: string;
}

// Decorative: the row button already names the title.
export function PosterSlab({ title, posterPath }: PosterSlabProps) {
  const [posterUrl, onPosterError] = usePosterUrl(posterPath);
  return (
    <span className="arr-poster" data-ink={inkIndex(title)} aria-hidden="true">
      {posterUrl && <img src={posterUrl} alt="" loading="lazy" referrerPolicy="no-referrer" onError={onPosterError} />}
    </span>
  );
}
