import { useState, useEffect } from 'react';
import { api } from '../services/api';

export type ApiHealth = 'checking' | 'online' | 'error';

const POLL_INTERVAL_MS = 30_000;

export function useApiHealth(enabled = true): ApiHealth {
  const [health, setHealth] = useState<ApiHealth>('checking');

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const check = () => {
      if (document.hidden) return;
      api.getHealth()
        .then(() => { if (!cancelled) setHealth('online'); })
        .catch(() => { if (!cancelled) setHealth('error'); });
    };
    check();
    const timer = setInterval(check, POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [enabled]);

  return health;
}
