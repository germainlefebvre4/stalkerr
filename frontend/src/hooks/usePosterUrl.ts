import { useState } from 'react';

/** Where the server redirects to a series' poster, for one the list could not name. */
export function seriesPosterLookupUrl(tvdbId: number | undefined): string | undefined {
  return tvdbId ? `/api/v1/posters/series/${tvdbId}` : undefined;
}

/**
 * The TMDB poster URL of a title, or null when there is none or it failed to load.
 * The fallback URL serves only a title without a path. A failure is forgotten when
 * `retryKey` changes, so that a reloaded list asks again.
 */
export function usePosterUrl(path: string | undefined, fallbackUrl?: string, retryKey?: object): [string | null, () => void] {
  const [failed, setFailed] = useState<{ url?: string; retryKey?: object }>({});
  const url = path ? `https://image.tmdb.org/t/p/w342${path}` : fallbackUrl;
  const hasFailed = url === failed.url && retryKey === failed.retryKey;
  return [url && !hasFailed ? url : null, () => setFailed({ url, retryKey })];
}
