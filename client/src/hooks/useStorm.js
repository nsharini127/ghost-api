import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { parseChaosTags } from '../lib/chaosTags.js';

export const STORM_SIZE = 20;

// Fires STORM_SIZE sequential GETs at `url`. Aborts on cancel, unmount or when `url` changes.
export function useStorm(url) {
  const [status, setStatus] = useState('idle'); // idle | running | done | cancelled
  const [results, setResults] = useState([]);
  const controllerRef = useRef(null);

  const abortActive = useCallback(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
  }, []);

  // A different URL (endpoint, count or fresh changed) invalidates any storm: the cleanup aborts
  // it (also on unmount) and the effect body resets the state.
  useEffect(() => {
    setStatus('idle');
    setResults([]);
    return abortActive;
  }, [url, abortActive]);

  const start = useCallback(async () => {
    abortActive();
    const controller = new AbortController();
    controllerRef.current = controller;
    setResults([]);
    setStatus('running');

    for (let i = 0; i < STORM_SIZE; i += 1) {
      const began = performance.now();
      let result;
      try {
        const res = await fetch(url, { cache: 'no-store', signal: controller.signal });
        await res.text();
        const tagText = res.headers.get('X-Ghost-Chaos') || 'none';
        const tags = parseChaosTags(tagText);
        result = {
          ok: res.ok,
          status: res.status,
          ms: Math.round(performance.now() - began),
          delayed: tags.some((t) => t.kind === 'delay'),
          removed: tags.filter((t) => t.kind === 'missing').reduce((n, t) => n + t.value, 0),
          tags: tagText,
        };
      } catch {
        if (controller.signal.aborted) return;
        result = {
          ok: false,
          status: 0,
          ms: Math.round(performance.now() - began),
          delayed: false,
          removed: 0,
          tags: 'none',
        };
      }
      if (controller.signal.aborted) return;
      setResults((prev) => [...prev, result]);
    }

    if (controllerRef.current === controller) controllerRef.current = null;
    setStatus('done');
  }, [url, abortActive]);

  const cancel = useCallback(() => {
    if (!controllerRef.current) return;
    abortActive();
    setStatus('cancelled');
  }, [abortActive]);

  const summary = useMemo(() => {
    const completed = results.length;
    if (completed === 0) return null;
    const okCount = results.filter((r) => r.ok).length;
    return {
      successPct: Math.round((okCount / completed) * 100),
      avgMs: Math.round(results.reduce((n, r) => n + r.ms, 0) / completed),
      fieldsRemoved: results.reduce((n, r) => n + r.removed, 0),
      errors: completed - okCount,
      completed,
    };
  }, [results]);

  return { status, results, summary, start, cancel };
}
