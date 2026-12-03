import { useState } from 'react';
import { ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown, Copy } from 'lucide-react';
import { tokenizeJson } from '../lib/jsonTokens.js';
import { useToast } from '../hooks/useToasts.js';

function Leaf({ value }) {
  // A scalar tokenizes to exactly one token; React escapes the text.
  const [tok] = tokenizeJson(value);
  if (!tok) return <span className="tok-null">undefined</span>;
  return <span className={`tok-${tok.kind}`}>{tok.text}</span>;
}

function summary(value) {
  if (Array.isArray(value)) {
    const n = value.length;
    return `[${n} ${n === 1 ? 'item' : 'items'}]`;
  }
  const n = Object.keys(value).length;
  return `{${n} ${n === 1 ? 'key' : 'keys'}}`;
}

function Node({ value, depth, expandAll }) {
  const isContainer = value !== null && typeof value === 'object';
  // Depth 0 is always open at first; deeper levels follow the global mode.
  const [open, setOpen] = useState(depth === 0 || expandAll);

  if (!isContainer) return <Leaf value={value} />;

  const isArray = Array.isArray(value);
  const entries = isArray ? value.map((v, i) => [i, v]) : Object.entries(value);
  const [openCh, closeCh] = isArray ? ['[', ']'] : ['{', '}'];
  if (entries.length === 0) return <span className="tok-punct">{openCh + closeCh}</span>;

  return (
    <>
      <button
        type="button"
        className="json__toggle"
        aria-expanded={open}
        aria-label={`${open ? 'Collapse' : 'Expand'} ${summary(value)}`}
        onClick={() => setOpen((o) => !o)}
      >
        {open ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}
      </button>
      {open ? (
        <>
          <span className="tok-punct">{openCh}</span>
          <div className="json__indent">
            {entries.map(([k, v], i) => (
              <div className="json__line" key={k}>
                {!isArray && (
                  <>
                    <span className="tok-key">{JSON.stringify(k)}</span>
                    <span className="tok-punct">: </span>
                  </>
                )}
                <Node value={v} depth={depth + 1} expandAll={expandAll} />
                {i < entries.length - 1 && <span className="tok-punct">,</span>}
              </div>
            ))}
          </div>
          <span className="tok-punct">{closeCh}</span>
        </>
      ) : (
        <button type="button" className="json__summary" onClick={() => setOpen(true)} tabIndex={-1}>
          {summary(value)}
        </button>
      )}
    </>
  );
}

export default function JsonViewer({ data, label = 'JSON response' }) {
  const toast = useToast();
  // `mode` remounts the tree so every node picks up the new default open state.
  const [mode, setMode] = useState({ expandAll: true, version: 0 });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(data, null, 2));
      toast.push('success', 'JSON copied to clipboard');
    } catch {
      toast.push('error', 'Copy failed');
    }
  };

  const setAll = (expandAll) => setMode((m) => ({ expandAll, version: m.version + 1 }));

  return (
    <div className="json-viewer">
      <div className="json-viewer__bar">
        <span className="json-viewer__label">{label}</span>
        <div className="row" style={{ gap: 6 }}>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setAll(false)}>
            <ChevronsDownUp size={14} aria-hidden="true" />
            Collapse all
          </button>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setAll(true)}>
            <ChevronsUpDown size={14} aria-hidden="true" />
            Expand all
          </button>
          <button type="button" className="btn btn--ghost btn--sm" onClick={copy}>
            <Copy size={14} aria-hidden="true" />
            Copy JSON
          </button>
        </div>
      </div>
      <div className="json" role="region" aria-label={label} tabIndex={0}>
        <Node key={mode.version} value={data} depth={0} expandAll={mode.expandAll} />
      </div>
    </div>
  );
}
