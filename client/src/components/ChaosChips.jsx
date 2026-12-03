import { parseChaosTags } from '../lib/chaosTags.js';

// Renders a Chaos_Tags string (X-Ghost-Chaos header or log entry) as coloured chips.
export default function ChaosChips({ tags }) {
  const items = parseChaosTags(tags);
  return (
    <span className="chips">
      {items.map((item, i) => (
        <span key={`${item.kind}-${i}`} className={`chip chip--${item.kind}`}>
          {item.label}
        </span>
      ))}
    </span>
  );
}
