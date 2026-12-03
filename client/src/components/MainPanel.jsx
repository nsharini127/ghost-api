import { useState } from 'react';
import { Ghost, ScrollText, Skull, Zap } from 'lucide-react';
import ChaosTab from './ChaosTab.jsx';
import EmptyState from './EmptyState.jsx';
import HowItWorks from './HowItWorks.jsx';
import LogsTab from './LogsTab.jsx';
import Tabs from './Tabs.jsx';
import TryTab from './TryTab.jsx';

const TABS = [
  { id: 'try', label: 'Try it', icon: <Zap size={15} aria-hidden="true" /> },
  { id: 'chaos', label: 'Chaos', icon: <Skull size={15} aria-hidden="true" /> },
  { id: 'logs', label: 'Logs', icon: <ScrollText size={15} aria-hidden="true" /> },
];

const MAX_FIELDS_SHOWN = 8;

function chaosChips(chaos) {
  const c = chaos || {};
  const chips = [];
  if (c.delayMs > 0) chips.push({ kind: 'delay', label: `delay ${c.delayMs}ms` });
  if (c.errorRate > 0) chips.push({ kind: 'error', label: `errors ${c.errorRate}%` });
  if (c.missingFieldRate > 0) chips.push({ kind: 'missing', label: `missing fields ${c.missingFieldRate}%` });
  return chips.length ? chips : [{ kind: 'none', label: 'calm' }];
}

export default function MainPanel({ endpoint, loading, onUpdate }) {
  const [tab, setTab] = useState('try');

  if (!endpoint) {
    if (loading) {
      return (
        <div className="stack" aria-busy="true">
          <div className="skeleton" style={{ height: 28, width: 220 }} />
          <div className="skeleton" style={{ height: 16, width: 320 }} />
          <div className="skeleton skeleton--row" />
        </div>
      );
    }
    return (
      <EmptyState icon={<Ghost size={40} aria-hidden="true" />} title="No endpoint selected">
        <p>Pick a spirit from the sidebar, or create a new endpoint to get started.</p>
      </EmptyState>
    );
  }

  const fields = Object.entries(endpoint.schema || {});
  const shown = fields.slice(0, MAX_FIELDS_SHOWN);
  const extra = fields.length - shown.length;

  return (
    <>
      <header className="main-panel__head">
        <div className="row" style={{ alignItems: 'baseline' }}>
          <h1 className="main-panel__title">{endpoint.name}</h1>
          <code className="main-panel__slug">/{endpoint.slug}</code>
        </div>
        <div className="main-panel__summary">
          <span className="muted">
            {fields.length} {fields.length === 1 ? 'field' : 'fields'} · {endpoint.recordCount}{' '}
            {endpoint.recordCount === 1 ? 'record' : 'records'}
          </span>
          <ul className="main-panel__fields" aria-label="Fields">
            {shown.map(([name, type]) => (
              <li key={name} className="field-tag">
                <span>{name}</span>
                <span className="field-tag__type">{type}</span>
              </li>
            ))}
            {extra > 0 && <li className="field-tag field-tag--more">+{extra} more</li>}
          </ul>
          <div className="row" style={{ gap: 8 }}>
            <span className="muted">Chaos</span>
            <span className="chips">
              {chaosChips(endpoint.chaos).map((c) => (
                <span key={c.kind} className={`chip chip--${c.kind}`}>
                  {c.label}
                </span>
              ))}
            </span>
          </div>
        </div>
      </header>

      <HowItWorks />

      <Tabs tabs={TABS} active={tab} onChange={setTab} idPrefix="panel" />

      <div
        key={tab}
        className="tab-panel"
        role="tabpanel"
        id={`panel-panel-${tab}`}
        aria-labelledby={`panel-tab-${tab}`}
        tabIndex={0}
      >
        {/* Keyed by slug so response, count and fresh reset when the endpoint changes. */}
        {tab === 'try' && <TryTab key={endpoint.slug} endpoint={endpoint} />}
        {tab === 'chaos' && <ChaosTab key={endpoint.slug} endpoint={endpoint} onSaved={onUpdate} />}
        {tab === 'logs' && <LogsTab key={endpoint.slug} endpoint={endpoint} />}
      </div>
    </>
  );
}
