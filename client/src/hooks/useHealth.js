import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { usePolling } from './usePolling.js';

const COLD_START_MS = 1500;
const REQUEST_TIMEOUT_MS = 5000;
const POLL_MS = 30000;

export function backoffDelay(attempt) {
  return Math.min(1000 * 2 ** attempt, 5000);
}

async function check() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await api.health({ signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

// status: 'checking' (first request pending) | 'waking' (not answering) | 'alive'
export function useHealth() {
  const [status, setStatus] = useState('checking');
  const [storage, setStorage] = useState(null);
  const [coldStart, setColdStart] = useState(false);

  // Cold start flag: first check did not answer within the threshold.
  useEffect(() => {
    const t = setTimeout(() => {
      setColdStart(true);
      setStatus((s) => (s === 'alive' ? s : 'waking'));
    }, COLD_START_MS);
    return () => clearTimeout(t);
  }, []);

  // Until alive: check now, retry with backoff 1000 -> 5000 ms.
  useEffect(() => {
    if (status === 'alive') return undefined;
    let cancelled = false;
    let timer = null;
    let attempt = 0;

    const tryOnce = async () => {
      try {
        const data = await check();
        if (cancelled) return;
        setStorage(data?.storage ?? null);
        setStatus('alive');
      } catch {
        if (cancelled) return;
        timer = setTimeout(tryOnce, backoffDelay(attempt++));
      }
    };
    tryOnce();

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // Only re-run when switching between alive and not alive.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status === 'alive']);

  // Once alive: poll every 30 s; a failed poll goes back to the retry loop.
  usePolling(
    async () => {
      try {
        const data = await check();
        setStorage(data?.storage ?? null);
      } catch {
        setStatus('waking');
      }
    },
    { intervalMs: POLL_MS, enabled: status === 'alive' },
  );

  // The overlay is for the initial wake-up only.
  const showOverlay = coldStart && status !== 'alive';

  return { status, storage, showOverlay };
}
