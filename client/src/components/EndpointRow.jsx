import { Clock, Skull, Trash2, Unlink } from 'lucide-react';

function chaosParts(chaos) {
  const c = chaos || {};
  return [
    c.delayMs > 0 && { key: 'delay', label: `delay ${c.delayMs}ms`, Icon: Clock },
    c.errorRate > 0 && { key: 'error', label: `errors ${c.errorRate}%`, Icon: Skull },
    c.missingFieldRate > 0 && { key: 'missing', label: `missing fields ${c.missingFieldRate}%`, Icon: Unlink },
  ].filter(Boolean);
}

export default function EndpointRow({ endpoint, selected, onSelect, onDelete }) {
  const fieldCount = Object.keys(endpoint.schema || {}).length;
  const parts = chaosParts(endpoint.chaos);

  return (
    <li className={`endpoint-row${selected ? ' endpoint-row--selected' : ''}`}>
      <button
        type="button"
        className="endpoint-row__select"
        aria-current={selected ? 'true' : undefined}
        onClick={() => onSelect(endpoint.slug)}
        aria-label={`${endpoint.slug}, ${fieldCount} ${fieldCount === 1 ? 'field' : 'fields'}${
          parts.length ? `, chaos: ${parts.map((p) => p.label).join(', ')}` : ''
        }`}
      >
        <span className="endpoint-row__slug">{endpoint.slug}</span>
        <span className="endpoint-row__meta">
          <span>
            {fieldCount} {fieldCount === 1 ? 'field' : 'fields'}
          </span>
          {parts.length > 0 && (
            <span className="badge" title={parts.map((p) => p.label).join(', ')}>
              {parts.map(({ key, Icon }) => (
                <Icon key={key} size={11} aria-hidden="true" />
              ))}
              possessed
            </span>
          )}
        </span>
        <span className="muted" style={{ fontSize: 12 }}>
          {endpoint.name}
        </span>
      </button>
      <button
        type="button"
        className="btn btn--icon btn--danger endpoint-row__delete"
        aria-label={`Delete endpoint ${endpoint.slug}`}
        onClick={() => onDelete(endpoint)}
      >
        <Trash2 size={16} aria-hidden="true" />
      </button>
    </li>
  );
}
