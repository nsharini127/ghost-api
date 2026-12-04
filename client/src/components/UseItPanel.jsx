import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import Tabs from './Tabs.jsx';
import { buildCurl, buildFetchSnippet } from '../lib/snippets.js';

const TABS = [
  { id: 'fetch', label: 'JavaScript fetch' },
  { id: 'curl', label: 'curl' },
];

// Collapsible, ready-to-paste snippets for the current mock URL. `onCopy(text, what, key)` is TryTab's copy helper.
export default function UseItPanel({ url, onCopy, copiedKey }) {
  const [tab, setTab] = useState('fetch');
  const isFetch = tab === 'fetch';
  const snippet = isFetch ? buildFetchSnippet(url) : buildCurl(url);
  const name = isFetch ? 'JavaScript fetch snippet' : 'curl snippet';
  const key = `useit-${tab}`;
  const copied = copiedKey === key;
  return (
    <details className="useit">
      <summary className="useit__summary">Use it in your app</summary>
      <div className="useit__body">
        <div className="useit__bar">
          <Tabs tabs={TABS} active={tab} onChange={setTab} idPrefix="useit" label="Snippet language" />
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            aria-label={`Copy ${name}`}
            onClick={() => onCopy(snippet, isFetch ? 'JavaScript snippet' : 'curl snippet', key)}
          >
            {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
            Copy
          </button>
        </div>
        <div role="tabpanel" id={`useit-panel-${tab}`} aria-labelledby={`useit-tab-${tab}`}>
          <pre className="useit__code mono" tabIndex={0}>
            {snippet}
          </pre>
        </div>
      </div>
    </details>
  );
}
