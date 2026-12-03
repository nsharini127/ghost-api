import { useEffect, useState } from 'react';
import GhostIcon from './GhostIcon.jsx';

const FADE_MS = 300;

export default function ColdStartOverlay({ show }) {
  const [mounted, setMounted] = useState(show);

  useEffect(() => {
    if (show) {
      setMounted(true);
      return undefined;
    }
    const t = setTimeout(() => setMounted(false), FADE_MS);
    return () => clearTimeout(t);
  }, [show]);

  if (!mounted) return null;

  return (
    <div
      className={`cold-start${show ? '' : ' cold-start--leaving'}`}
      role="status"
      aria-live="polite"
    >
      <GhostIcon size={112} className="cold-start__ghost" />
      <div>
        <p className="cold-start__text">Summoning the ghost… free servers sleep, this takes ~30–60s</p>
        <p className="cold-start__sub">Hang tight. We keep retrying until it answers.</p>
      </div>
    </div>
  );
}
