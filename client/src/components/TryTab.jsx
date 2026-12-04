import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Ghost, Loader2, Terminal, X, Zap } from 'lucide-react';
import ResponseViewer from './ResponseViewer.jsx';
import StormStrip from './StormStrip.jsx';
import StormSummary from './StormSummary.jsx';
import Tooltip from './Tooltip.jsx';
import UseItPanel from './UseItPanel.jsx';
import { useStorm } from '../hooks/useStorm.js';
import { useToast } from '../hooks/useToasts.js';
import { buildCurl } from '../lib/curl.js';

const MAX_COUNT = 50;

// Returns the integer count, or null when the text is not a whole number in 1..50.
function parseCount(text) {
  const t = String(text).trim();
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return n >= 1 && n <= MAX_COUNT ? n : null;
}

// Reflects the controls in the URL; count is only added when it differs from the endpoint default.
export function buildMockUrl(base, count, fresh, defaultCount) {
  const params = [];
  if (count != null && count !== defaultCount) params.push(`count=${count}`);
  if (fresh) params.push('fresh=true');
  return params.length ? `${base}?${params.join('&')}` : base;
}

export default function TryTab({ endpoint }) {
  const toast = useToast();
  const defaultCount = Math.min(Math.max(endpoint.recordCount || 1, 1), MAX_COUNT);
  const [countText, setCountText] = useState(String(defaultCount));
  const [fresh, setFresh] = useState(false);
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState(null);
  const [copied, setCopied] = useState(null);
  const [view, setView] = useState('json');
  const abortRef = useRef(null);
  const copiedTimer = useRef(null);

  const count = parseCount(countText);
  const countError = count == null ? `Enter a whole number from 1 to ${MAX_COUNT}` : null;
  const url = useMemo(
    () => buildMockUrl(endpoint.mockUrl, count, fresh, defaultCount),
    [endpoint.mockUrl, count, fresh, defaultCount],
  );

  const storm = useStorm(url);
  const stormRunning = storm.status === 'running';

  // Selected storm square (index or null) and whether a storm ran after the last Summon.
  const [selected, setSelected] = useState(null);
  const [stormTouched, setStormTouched] = useState(false);

  // A different URL invalidates the storm (useStorm resets itself), so drop the selection too.
  useEffect(() => {
    setSelected(null);
    setStormTouched(false);
  }, [url]);

  const startStorm = () => {
    setSelected(null);
    setStormTouched(true);
    storm.start();
  };

  // Abort any in-flight request and drop timers on unmount (MainPanel keys this tab by slug).
  useEffect(
    () => () => {
      abortRef.current?.abort();
      clearTimeout(copiedTimer.current);
    },
    [],
  );

  const copy = useCallback(
    async (text, what, key) => {
      try {
        await navigator.clipboard.writeText(text);
        toast.push('success', `${what} copied to clipboard`);
        setCopied(key);
        clearTimeout(copiedTimer.current);
        copiedTimer.current = setTimeout(() => setCopied(null), 1500);
      } catch {
        toast.push('error', 'Copy failed. Your browser blocked clipboard access.');
      }
    },
    [toast],
  );

  const summon = async () => {
    if (countError || loading) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setResponse(null);
    setSelected(null);
    setStormTouched(false);
    const started = performance.now();
    try {
      const res = await fetch(url, { cache: 'no-store', signal: controller.signal });
      const text = await res.text();
      const ms = Math.round(performance.now() - started);
      let body;
      try {
        body = JSON.parse(text);
      } catch {
        body = text;
      }
      if (controller.signal.aborted) return;
      setResponse({
        ok: res.ok,
        status: res.status,
        statusText: res.statusText,
        ms,
        chaosHeader: res.headers.get('X-Ghost-Chaos') || 'none',
        body,
        error: null,
      });
    } catch (err) {
      if (controller.signal.aborted) return;
      setResponse({
        ok: false,
        status: 0,
        statusText: '',
        ms: Math.round(performance.now() - started),
        chaosHeader: null,
        body: null,
        error: err?.message || 'The request failed before a response arrived.',
      });
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setLoading(false);
      }
    }
  };

  let announcement = '';
  if (loading) announcement = 'Summoning records…';
  else if (response) {
    announcement = response.error
      ? `Network error: ${response.error}`
      : `Response ${response.status} in ${response.ms} milliseconds. Chaos: ${response.chaosHeader}.`;
  }

  let stormAnnouncement = '';
  if (selected != null && storm.results[selected]) {
    stormAnnouncement = `Showing the response for storm request ${selected + 1}.`;
  } else if (stormRunning) stormAnnouncement = 'Haunt Storm running';
  else if (storm.summary && (storm.status === 'done' || storm.status === 'cancelled')) {
    const s = storm.summary;
    stormAnnouncement = `Haunt Storm ${storm.status === 'cancelled' ? 'cancelled' : 'finished'}: ${s.successPct} percent succeeded, average latency ${s.avgMs} milliseconds, ${s.fieldsRemoved} fields removed.`;
  }

  // Which response the viewer shows: selected square, else the latest storm request, else Summon.
  const stormResult = (i) => {
    const r = storm.results[i];
    if (!r) return null;
    return {
      ok: r.ok,
      status: r.status,
      statusText: r.statusText,
      ms: r.ms,
      chaosHeader: r.error ? null : r.tags,
      body: r.body,
      error: r.error,
    };
  };
  const lastIndex = storm.results.length - 1;
  let shown = response;
  let shownLabel = 'Response';
  if (selected != null && storm.results[selected]) {
    shown = stormResult(selected);
    shownLabel = `Response for storm request ${selected + 1}`;
  } else if (stormTouched && lastIndex >= 0) {
    shown = stormResult(lastIndex);
    shownLabel = `Response for storm request ${lastIndex + 1}`;
  }

  return (
    <div className="stack try-tab">
      <div className="url-bar" data-tour="url-bar">
        <span className="url-bar__method">GET</span>
        <span className="url-bar__url" title={url}>
          {url}
        </span>
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => copy(url, 'URL', 'url')}>
          {copied === 'url' ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
          Copy URL
        </button>
        <Tooltip text="Copy a terminal command that calls this endpoint" align="end">
          {(tipId) => (
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              aria-describedby={tipId}
              onClick={() => copy(buildCurl(url), 'curl command', 'curl')}
            >
              {copied === 'curl' ? <Check size={14} aria-hidden="true" /> : <Terminal size={14} aria-hidden="true" />}
              Copy as curl
            </button>
          )}
        </Tooltip>
      </div>
      <UseItPanel url={url} onCopy={copy} copiedKey={copied} />
      <div className="controls">
        <div className="field">
          <label className="field__label" htmlFor="try-count">
            Records (1–{MAX_COUNT})
          </label>
          <input
            id="try-count"
            className="input input--count input--mono"
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_COUNT}
            step={1}
            value={countText}
            onChange={(e) => setCountText(e.target.value)}
            aria-invalid={countError ? 'true' : undefined}
            aria-describedby={countError ? 'try-count-error' : undefined}
          />
        </div>
        <Tooltip text="Return new random data on every call instead of stable records" align="start">
          {(tipId) => (
            <label className="toggle" style={{ paddingBottom: 8 }}>
              <input
                type="checkbox"
                checked={fresh}
                onChange={(e) => setFresh(e.target.checked)}
                aria-describedby={tipId}
              />
              <span className="toggle__track" aria-hidden="true" />
              <span>Fresh data</span>
            </label>
          )}
        </Tooltip>
        <div className="try-tab__actions">
          <Tooltip text="Send one GET request to this mock endpoint">
            {(tipId) => (
              <button
                type="button"
                className="btn btn--primary btn--lg"
                data-tour="summon"
                onClick={summon}
                disabled={loading || stormRunning || Boolean(countError)}
                aria-busy={loading}
                aria-describedby={tipId}
              >
                {loading ? (
                  <>
                    <Loader2 size={18} className="spin" aria-hidden="true" />
                    Summoning…
                  </>
                ) : (
                  <>
                    <Ghost size={18} aria-hidden="true" />
                    Summon
                  </>
                )}
              </button>
            )}
          </Tooltip>
          {stormRunning ? (
            <button type="button" className="btn btn--danger btn--lg btn--storm-cancel" onClick={storm.cancel}>
              <X size={18} aria-hidden="true" />
              Cancel
            </button>
          ) : (
            <Tooltip text="Fire 20 requests in a row to see how chaos plays out" align="end">
              {(tipId) => (
                <button
                  type="button"
                  className="btn btn--storm btn--lg"
                  data-tour="haunt-storm"
                  onClick={startStorm}
                  disabled={loading || Boolean(countError)}
                  aria-describedby={tipId}
                >
                  <Zap size={18} aria-hidden="true" />
                  Haunt Storm
                </button>
              )}
            </Tooltip>
          )}
        </div>
      </div>
      {countError && (
        <p id="try-count-error" className="field__error" role="alert">
          {countError}
        </p>
      )}

      {storm.status !== 'idle' && (
        <section className="card storm-card" aria-label="Haunt Storm">
          <StormStrip
            results={storm.results}
            status={storm.status}
            selected={selected}
            onSelect={setSelected}
          />
          {(storm.status === 'done' || storm.status === 'cancelled') && (
            <StormSummary summary={storm.summary} cancelled={storm.status === 'cancelled'} />
          )}
        </section>
      )}

      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {stormAnnouncement}
      </p>

      {loading && (
        <div className="state" aria-hidden="true">
          <Ghost size={32} className="try-tab__float" />
          <p>Summoning records…</p>
        </div>
      )}

      {!loading && !shown && stormRunning && (
        <div className="state" aria-hidden="true">
          <Zap size={32} className="try-tab__float" />
          <p>Waiting for the first storm response…</p>
        </div>
      )}

      {!loading && !shown && !stormRunning && (
        <div className="state">
          <Ghost size={32} aria-hidden="true" />
          <p className="state__title">Nothing summoned yet</p>
          <p>Press Summon to call this endpoint exactly like your app would.</p>
        </div>
      )}

      {!loading && shown && (
        <ResponseViewer
          key={shownLabel}
          response={shown}
          label={shownLabel}
          schema={endpoint.schema}
          view={view}
          onViewChange={setView}
        />
      )}
    </div>
  );
}
