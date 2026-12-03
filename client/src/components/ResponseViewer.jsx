import { TriangleAlert } from 'lucide-react';
import ChaosChips from './ChaosChips.jsx';
import JsonViewer from './JsonViewer.jsx';
import RecordCards from './RecordCards.jsx';
import StatusPill from './StatusPill.jsx';
import { toRecordList } from '../lib/records.js';

const VIEWS = [
  { id: 'json', label: 'JSON' },
  { id: 'cards', label: 'Cards' },
];

// Shows one response: { ok, status, statusText, ms, chaosHeader, body, error }.
// `label` names the region (e.g. "Response" or "Storm request 7 response").
export default function ResponseViewer({
  response,
  label = 'Response',
  schema = null,
  view = 'json',
  onViewChange,
}) {
  if (!response) return null;
  const isJson = response.body !== null && typeof response.body === 'object';
  const canCards = Boolean(response.ok) && !response.error && toRecordList(response.body).length > 0;
  const showCards = view === 'cards' && canCards;
  const showNote = view === 'cards' && !canCards;
  return (
    <section className="response" aria-label={label}>
      <div className="response__meta">
        <StatusPill status={response.status} statusText={response.statusText} />
        <span className="mono">{response.ms} ms</span>
        {response.chaosHeader != null && <ChaosChips tags={response.chaosHeader} />}
        {onViewChange && (
          <div className="seg-wrap">
            {showNote && <span className="seg-note">Cards need a successful object or array response</span>}
            <div className="seg" role="group" aria-label="Response view">
              {VIEWS.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  className="seg__btn"
                  aria-pressed={view === v.id}
                  onClick={() => onViewChange(v.id)}
                >
                  {v.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
      {response.error ? (
        <div className="state state--error" role="alert">
          <TriangleAlert size={28} aria-hidden="true" />
          <p className="state__title">The request never got a response</p>
          <p>{response.error}</p>
        </div>
      ) : showCards ? (
        <RecordCards body={response.body} schema={schema} />
      ) : isJson ? (
        <JsonViewer data={response.body} />
      ) : (
        <pre className="json">{String(response.body)}</pre>
      )}
    </section>
  );
}
