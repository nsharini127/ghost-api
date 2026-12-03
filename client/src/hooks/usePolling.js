import { useEffect, useRef } from 'react';

// Calls fn immediately, then every intervalMs, while enabled and the document is visible.
// Refreshes at once when the document becomes visible. Never runs overlapping calls.
export function usePolling(fn, { intervalMs, enabled = true }) {
  const fnRef = useRef(fn);
  fnRef.current = fn;

  useEffect(() => {
    if (!enabled) return undefined;
    let timer = null;
    let inFlight = false;
    let disposed = false;

    const run = async () => {
      if (inFlight || disposed) return;
      inFlight = true;
      try {
        await fnRef.current();
      } catch {
        // errors are the callback's responsibility
      } finally {
        inFlight = false;
      }
    };

    const isVisible = () => document.visibilityState === 'visible';

    const start = () => {
      if (timer !== null) return;
      timer = setInterval(run, intervalMs);
    };
    const stop = () => {
      if (timer !== null) {
        clearInterval(timer);
        timer = null;
      }
    };

    const onVisibility = () => {
      if (isVisible()) {
        run();
        start();
      } else {
        stop();
      }
    };

    if (isVisible()) {
      run();
      start();
    }
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      disposed = true;
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [intervalMs, enabled]);
}
