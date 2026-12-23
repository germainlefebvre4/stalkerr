import { useEffect, useState } from 'react';
import { api } from '../services/api';

export const SEERR_URL_SETTING = 'seerr.external_url';

// Read once per page load: the settings endpoint resolves the origin of every
// field, too much to repeat at each panel opening.
let cached: Promise<string> | null = null;

/** Drops the kept address, so that the next panel reads it again. */
export function forgetSeerrUrl(): void {
  cached = null;
}

function readSeerrUrl(): Promise<string> {
  if (cached) return cached;

  // Starting the request inside a promise chain turns even a synchronous
  // failure into "no link" instead of an exception in the panel.
  const read = Promise.resolve()
    .then(() => api.getSettings())
    .then(({ settings }) => String(settings.find(f => f.key === SEERR_URL_SETTING)?.value ?? ''));
  // A failed read is not kept: the next panel tries again.
  read.catch(() => {
    if (cached === read) cached = null;
  });
  cached = read;
  return read;
}

/**
 * The configured Seerr address, or `''` while there is none to offer: not asked
 * for, not loaded yet, not set, or the request failed.
 */
export function useSeerrUrl(enabled: boolean): string {
  const [address, setAddress] = useState('');

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;
    readSeerrUrl()
      .then(value => {
        if (!cancelled) setAddress(value);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [enabled]);

  return enabled ? address : '';
}
