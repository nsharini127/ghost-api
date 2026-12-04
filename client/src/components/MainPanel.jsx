import { Ghost, ScrollText, Skull, Zap } from 'lucide-react';
import ChaosTab from './ChaosTab.jsx';
import EmptyState from './EmptyState.jsx';
import LogsTab from './LogsTab.jsx';
import Tabs from './Tabs.jsx';
import TryTab from './TryTab.jsx';
import WelcomeCard from './WelcomeCard.jsx';

const TABS = [
  { id: 'try', label: 'Try it', icon: <Zap size={15} aria-hidden="true" /> },
  { id: 'chaos', label: 'Chaos', tourId: 'chaos', icon: <Skull size={15} aria-hidden="true" /> },
  { id: 'logs', label: 'Logs', tourId: 'logs', icon: <ScrollText size={15} aria-hidden="true" /> },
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

// Controlled tab host: the active tab lives in App.jsx (`tab`, `onTabChange`).
export default function MainPanel({ endpoint, loading, onUpdate, tab = 'try', onTabChange }) {
  if (!endpoint) {
    if (loading) {
      return (
        <>
          <WelcomeCard />
          <div className="stack" aria-busy="true">
            <div className="skeleton" style={{ height: 28, width: 220 }} />
            <div className="skeleton" style={{ height: 16, width: 320 }} />
            <div className="skeleton skeleton--row" />
          </div>
        </>
      );
    }
    return (
      <>
        <WelcomeCard />
        <EmptyState icon={<Ghost size={40} aria-hidden="true" />} title="No endpoint selected">
          <p>Pick a spirit from the sidebar, or create a new endpoint to get started.</p>
        </EmptyState>
      </>
    );
  }

  const fields = Object.entries(endpoint.schema || {});
  const shown = fields.slice(0, MAX_FIELDS_SHOWN);
  const extra = fields.length - shown.length;

  return (
    <>
      <WelcomeCard />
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

      <Tabs tabs={TABS} active={tab} onChange={onTabChange} idPrefix="panel" />

      {/*
        Decision: Try it stays mounted and is only hidden while Chaos or Logs show, so the last
        response, storm results, selected square, view, count and fresh toggle survive tab
        switches, and a running Haunt Storm keeps running. It is keyed by slug so it still resets
        when the endpoint changes. Chaos and Logs mount only while active: Logs polls only while
        shown and Chaos reloads its draft from the endpoint. Every panel wrapper stays in the DOM
        so each tab's aria-controls resolves.
      */}
      <div
        className="tab-panel"
        role="tabpanel"
        id="panel-panel-try"
        aria-labelledby="panel-tab-try"
        tabIndex={0}
        hidden={tab !== 'try'}
      >
        <TryTab key={endpoint.slug} endpoint={endpoint} />
      </div>
      <div
        className="tab-panel"
        role="tabpanel"
        id="panel-panel-chaos"
        aria-labelledby="panel-tab-chaos"
        tabIndex={0}
        hidden={tab !== 'chaos'}
      >
        {tab === 'chaos' && <ChaosTab key={endpoint.slug} endpoint={endpoint} onSaved={onUpdate} />}
      </div>
      <div
        className="tab-panel"
        role="tabpanel"
        id="panel-panel-logs"
        aria-labelledby="panel-tab-logs"
        tabIndex={0}
        hidden={tab !== 'logs'}
      >
        {tab === 'logs' && <LogsTab key={endpoint.slug} endpoint={endpoint} />}
      </div>
    </>
  );
}
