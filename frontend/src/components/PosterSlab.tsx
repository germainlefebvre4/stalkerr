import type { ReactNode } from 'react';
import { usePosterUrl } from '../hooks/usePosterUrl';
import { inkIndex } from '../utils/playlistCards';

interface PosterSlabProps {
  title: string;
  /** TMDB poster path; without it, or if it fails to load, the slab shows its ink. */
  posterPath?: string;
  className?: string;
  /** Drawn over the artwork; the caller's CSS decides what stays visible with an image. */
  children?: ReactNode;
}

// Decorative: the row button already names the title.
export function PosterSlab({ title, posterPath, className, children }: PosterSlabProps) {
  const [posterUrl, onPosterError] = usePosterUrl(posterPath);
  return (
    <span className={className ? `arr-poster ${className}` : 'arr-poster'} data-ink={inkIndex(title)} aria-hidden="true">
      {posterUrl && <img src={posterUrl} alt="" loading="lazy" referrerPolicy="no-referrer" onError={onPosterError} />}
      {children}
    </span>
  );
}
