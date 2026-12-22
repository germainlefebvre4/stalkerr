/*
 * IPTV links carry the account credentials in their path or query string, so a
 * source URL is never printed as it is outside a disclosure the user opens.
 */

/** The last segment of a source URL: enough to tell two downloads apart. */
export function sourceName(url: string): string {
  try {
    const { pathname, host } = new URL(url);
    return pathname.split('/').filter(Boolean).pop() ?? host;
  } catch {
    return '';
  }
}

/** A URL cut down to where it points: scheme, host and last segment. */
export function maskUrl(url: string): string {
  try {
    return `${new URL(url).origin}/…/${sourceName(url)}`;
  } catch {
    return '…';
  }
}

/** Masks every URL quoted inside a message, such as a network error. */
export function redactUrls(message: string): string {
  return message.replace(/https?:\/\/[^\s"'<>]+/gi, maskUrl);
}
