import { useState } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { safeGet, safeSet } from '../lib/storage.js';

const KEY = 'ghost-api:howItWorksDismissed';

const STEPS = [
  { n: 1, tone: 'purple', text: 'Define a schema' },
  { n: 2, tone: 'green', text: 'Get a live mock URL' },
  { n: 3, tone: 'orange', text: 'Add chaos to test how your frontend survives slow, broken APIs' },
];

// Remembers a dismissal for the page session when localStorage is unavailable,
// so the strip stays hidden if MainPanel unmounts and remounts it.
let dismissedThisSession = false;

export default function HowItWorks() {
  const [visible, setVisible] = useState(() => !dismissedThisSession && safeGet(KEY) !== '1');

  if (!visible) return null;

  function dismiss() {
    dismissedThisSession = true;
    setVisible(false);
    safeSet(KEY, '1');
  }

  return (
    <section className="howto" aria-label="How it works">
      <span className="howto__label">How it works</span>
      <ol className="howto__steps">
        {STEPS.map((s, i) => (
          <li key={s.n} className="howto__item">
            <span className="howto__step">
              <span className={`howto__badge howto__badge--${s.tone}`} aria-hidden="true">
                {s.n}
              </span>
              <span className="howto__text">
                <span className="sr-only">{s.n}) </span>
                {s.text}
              </span>
            </span>
            {i < STEPS.length - 1 && (
              <ArrowRight className="howto__arrow" size={14} aria-hidden="true" />
            )}
          </li>
        ))}
      </ol>
      <button
        type="button"
        className="btn btn--icon howto__dismiss"
        aria-label="Dismiss how it works"
        onClick={dismiss}
      >
        <X size={16} aria-hidden="true" />
      </button>
    </section>
  );
}
