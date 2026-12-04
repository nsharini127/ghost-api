import { driver } from 'driver.js';
import { useCallback, useEffect, useRef } from 'react';
import { safeGet, safeSet } from '../lib/storage.js';
import { resolveSteps, TOUR_SEEN_KEY } from '../lib/tour.js';

function prefersReducedMotion() {
  try {
    return Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  } catch {
    return false;
  }
}

function nextFrames(count, cb) {
  let id = 0;
  let cancelled = false;
  const step = (left) => {
    id = requestAnimationFrame(() => {
      if (cancelled) return;
      if (left > 1) step(left - 1);
      else cb();
    });
  };
  step(count);
  return () => {
    cancelled = true;
    cancelAnimationFrame(id);
  };
}

// Guided tour. `ready` must be true only when health is alive, endpoints are loaded, an endpoint is
// selected, the Try it tab is active and no modal, dialog or cold-start overlay is showing.
// The tour auto-starts once (ref guards the broken-storage case); replay() always restarts it.
export function useTour({ ready }) {
  const driverRef = useRef(null);
  const autoStarted = useRef(false);
  const unmounting = useRef(false);

  const start = useCallback(() => {
    try {
      driverRef.current?.destroy();
      const steps = resolveSteps((selector) => !!document.querySelector(selector)).map((s) => ({
        element: s.selector,
        popover: { description: s.text },
      }));
      if (steps.length === 0) return;
      const reduced = prefersReducedMotion();
      let instance = null;
      instance = driver({
        steps,
        showProgress: true,
        progressText: '{{current}} of {{total}}',
        nextBtnText: 'Next',
        prevBtnText: 'Back',
        doneBtnText: 'Done',
        showButtons: ['previous', 'next', 'close'],
        allowClose: true,
        popoverClass: 'ghost-tour',
        overlayOpacity: 0.6,
        animate: !reduced,
        smoothScroll: !reduced,
        onPopoverRender: (popover) => {
          try {
            const skip = document.createElement('button');
            skip.type = 'button';
            skip.className = 'ghost-tour__skip';
            skip.textContent = 'Skip';
            skip.addEventListener('click', () => instance?.destroy());
            popover.footerButtons.prepend(skip);
          } catch {
            /* the tour still works without the Skip button */
          }
        },
        onDestroyed: () => {
          if (driverRef.current === instance) driverRef.current = null;
          if (!unmounting.current) safeSet(TOUR_SEEN_KEY, '1');
        },
      });
      driverRef.current = instance;
      instance.drive();
    } catch {
      driverRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!ready || autoStarted.current || safeGet(TOUR_SEEN_KEY)) return undefined;
    // Wait for the freshly rendered Try it panel to be in the DOM.
    return nextFrames(2, () => {
      if (autoStarted.current) return;
      autoStarted.current = true;
      start();
    });
  }, [ready, start]);

  useEffect(() => {
    unmounting.current = false;
    return () => {
      unmounting.current = true;
      try {
        driverRef.current?.destroy();
      } catch {
        /* ignore */
      }
      driverRef.current = null;
    };
  }, []);

  const replay = useCallback(() => {
    nextFrames(2, start);
  }, [start]);

  return { replay };
}
