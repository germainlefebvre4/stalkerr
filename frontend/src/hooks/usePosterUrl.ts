import { useState } from 'react';

/** The TMDB poster URL of a card, or null when there is none or it failed to load. */
export function usePosterUrl(path: string | undefined): [string | null, () => void] {
  const [failedPath, setFailedPath] = useState<string>();
  const url = path && path !== failedPath ? `https://image.tmdb.org/t/p/w342${path}` : null;
  return [url, () => setFailedPath(path)];
}
