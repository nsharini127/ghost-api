import { STORM_SIZE } from '../hooks/useStorm.js';

function describe(r, n) {
  const parts = [`Request ${n}: ${r.status === 0 ? 'network error' : r.status}`, `${r.ms} ms`];
  if (r.delayed) parts.push('delayed');
  if (r.removed > 0) parts.push(`${r.removed} fields removed`);
  return parts.join(', ');
}

export default function StormStrip({ results, status, selected = null, onSelect }) {
  const total = STORM_SIZE;
  const running = status === 'running';
  return (
    <div className="storm">
      <div className="storm__head">
        <span className="storm__progress mono" aria-live="off">
          {results.length}/{total}
        </span>
        <ul className="storm-legend" aria-label="Legend">
          <li><span className="storm-key storm-key--ok" aria-hidden="true" /> ok</li>
          <li><span className="storm-key storm-key--bad" aria-hidden="true" /> error</li>
          <li><span className="storm-key storm-key--delayed" aria-hidden="true" /> delayed</li>
        </ul>
      </div>
      <ol className="storm-strip" aria-label="Haunt Storm requests">
        {Array.from({ length: total }, (_, i) => {
          const r = results[i];
          if (!r) {
            const active = running && i === results.length;
            const label = active ? `Request ${i + 1}: in flight` : `Request ${i + 1}: pending`;
            return (
              <li key={i}>
                <button
                  type="button"
                  className={`storm-square storm-square--empty${active ? ' storm-square--active' : ''}`}
                  title={label}
                  aria-label={label}
                  disabled
                />
              </li>
            );
          }
          const label = describe(r, i + 1);
          const isSelected = selected === i;
          const cls = ['storm-square', r.ok ? 'storm-square--ok' : 'storm-square--bad'];
          if (r.delayed) cls.push('storm-square--delayed');
          if (isSelected) cls.push('storm-square--selected');
          return (
            <li key={i}>
              <button
                type="button"
                className={cls.join(' ')}
                title={`${label}. Click to inspect.`}
                aria-label={label}
                aria-pressed={isSelected}
                onClick={() => onSelect?.(isSelected ? null : i)}
              >
                <span className="storm-square__n" aria-hidden="true">{r.ok ? i + 1 : '✕'}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
