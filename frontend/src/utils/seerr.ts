/**
 * Address of a title's page in Seerr, or `null` when it cannot be built. The
 * configured address ends up in an `href`: only an absolute `http(s)` URL is
 * accepted. A sub-path is kept; query, fragment and trailing slashes are not.
 */
export function seerrTitleUrl(address: string, mediaType: 'movie' | 'tv', tmdbId: number | undefined): string | null {
  if (!tmdbId) return null;

  let url: URL;
  try {
    url = new URL(address.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;

  return `${url.origin}${url.pathname.replace(/\/+$/, '')}/${mediaType}/${tmdbId}`;
}
