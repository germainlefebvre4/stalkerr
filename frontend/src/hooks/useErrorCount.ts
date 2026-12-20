import { useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';
import { COMBINED_PROBLEM_FILTER } from './useErrorsTab';

const POLL_INTERVAL_MS = 30_000;

// Total of downloads with a problem, for the badge on the Errors entry of the
// navigation rail. The Errors tab itself may not be mounted, so this polls the
// downloads endpoint on its own (`limit=1`: only `total` is read) and pauses
// while the document is hidden.
export function useErrorCount(enabled = true): number {
  const [count, setCount] = useState(0);

  const refresh = useCallback(() => {
    api.getDownloads(1, undefined, undefined, COMBINED_PROBLEM_FILTER)
      .then(data => setCount(data.total || 0))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setInterval> | undefined;

    const start = () => {
      refresh();
      timer = setInterval(refresh, POLL_INTERVAL_MS);
    };
    const stop = () => {
      if (timer !== undefined) clearInterval(timer);
      timer = undefined;
    };
    const onVisibility = () => {
      stop();
      if (!document.hidden) start();
    };

    if (!document.hidden) start();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [enabled, refresh]);

  return count;
}
