import { useState } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { safeGet, safeSet } from '../lib/storage.js';

const KEY = 'ghost-api:welcomeDismissed';

const STEPS = [
  { n: 1, tone: 'purple', text: 'Define a schema' },
  { n: 2, tone: 'green', text: 'Get a live mock URL' },
  { n: 3, tone: 'orange', text: 'Add chaos to test how your frontend survives slow, broken APIs' },
];

// Session fallback: keeps the card hidden after dismissal when localStorage fails.
let dismissedThisSession = false;

export default function WelcomeCard() {
  const [visible, setVisible] = useState(() => !dismissedThisSession && safeGet(KEY) !== '1');

  if (!visible) return null;

  function dismiss() {
    dismissedThisSession = true;
    setVisible(false);
    safeSet(KEY, '1');
  }

  return (
    <section className="welcome" aria-label="Welcome to Ghost API">
      <div className="welcome__body">
        <p>
          <span aria-hidden="true">👻 </span>
          <strong>Got a frontend but no backend yet?</strong> Ghost API summons a fake one in seconds: describe your
          data and get a live link that returns realistic records.
        </p>
        <p>
          Then possess it. Make it slow, make it crash, make fields vanish, and see if your app survives the haunting
          before real users ever do.
        </p>
        <ol className="welcome__steps">
          {STEPS.map((s, i) => (
            <li key={s.n} className="welcome__item">
              <span className="welcome__step">
                <span className={`welcome__badge welcome__badge--${s.tone}`} aria-hidden="true">
                  {s.n}
                </span>
                <span>
                  <span className="sr-only">{s.n}) </span>
                  {s.text}
                </span>
              </span>
              {i < STEPS.length - 1 && <ArrowRight className="welcome__arrow" size={14} aria-hidden="true" />}
            </li>
          ))}
        </ol>
      </div>
      <button
        type="button"
        className="btn btn--icon welcome__dismiss"
        aria-label="Dismiss welcome message"
        onClick={dismiss}
      >
        <X size={16} aria-hidden="true" />
      </button>
    </section>
  );
}
