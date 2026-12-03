import { useCallback, useRef, useState } from 'react';
import { Ghost, Trash2 } from 'lucide-react';
import { api } from '../lib/api.js';
import { usePolling } from '../hooks/usePolling.js';
import { useToast } from '../hooks/useToasts.js';
import ChaosChips from './ChaosChips.jsx';
import ConfirmDialog from './ConfirmDialog.jsx';
import EmptyState from './EmptyState.jsx';
import Skeleton from './Skeleton.jsx';
import StatusPill from './StatusPill.jsx';

const POLL_MS = 3000;
const LIMIT = 50;
const SLOW_MS = 1000;

function formatTime(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--:--:--';
  return d.toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export default function LogsTab({ endpoint }) {
  const slug = endpoint.slug;
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [refreshError, setRefreshError] = useState(null);
  const [freshIds, setFreshIds] = useState(() => new Set());
  const [confirming, setConfirming] = useState(false);
  const [clearing, setClearing] = useState(false);
  const seen = useRef(null); // null until the first successful load
  const epoch = useRef(0); // bumped on clear so stale in-flight polls are ignored

  const refresh = useCallback(async () => {
    const startedAt = epoch.current;
    try {
      const data = await api.listLogs({ slug, limit: LIMIT });
      if (startedAt !== epoch.current) return;
      const list = Array.isArray(data) ? data : [];
      if (seen.current === null) {
        seen.current = new Set(list.map((l) => l.id));
        setFreshIds(new Set());
      } else {
        const added = new Set();
        for (const l of list) {
          if (!seen.current.has(l.id)) {
            added.add(l.id);
            seen.current.add(l.id);
          }
        }
        setFreshIds(added);
      }
      setRows(list);
      setRefreshError(null);
    } catch (err) {
      if (startedAt !== epoch.current) return;
      setRefreshError(err?.message || 'Could not refresh logs.');
    } finally {
      if (startedAt === epoch.current) setLoaded(true);
    }
  }, [slug]);

  usePolling(refresh, { intervalMs: POLL_MS, enabled: true });

  const clear = async () => {
    setClearing(true);
    try {
      const res = await api.clearLogs({ slug });
      epoch.current += 1;
      seen.current = new Set();
      setRows([]);
      setFreshIds(new Set());
      setRefreshError(null);
      setLoaded(true);
      setConfirming(false);
      const n = res?.deleted ?? 0;
      toast.push('success', `Cleared ${n} ${n === 1 ? 'log entry' : 'log entries'}.`);
    } catch (err) {
      toast.push('error', err?.message || 'Could not clear logs.');
      setConfirming(false);
    } finally {
      setClearing(false);
    }
  };

  const showTable = loaded && rows.length > 0;

  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <div className="row" style={{ gap: 12 }}>
          <span className="health health--alive" role="status">
            <span className="health__dot" aria-hidden="true" />
            Live · refreshes every 3s
          </span>
          <span className="muted" aria-live="polite">
            {loaded ? `${rows.length} ${rows.length === 1 ? 'entry' : 'entries'}` : 'Loading…'}
          </span>
        </div>
        <button
          type="button"
          className="btn btn--danger btn--sm"
          onClick={() => setConfirming(true)}
          disabled={!showTable || clearing}
        >
          <Trash2 size={14} aria-hidden="true" />
          Clear logs
        </button>
      </div>

      {refreshError && (
        <div className="notice notice--error" role="alert">
          {showTable || loaded
            ? `Couldn’t refresh logs: ${refreshError} Showing the last known entries; retrying…`
            : refreshError}
        </div>
      )}

      {!loaded && <Skeleton rows={5} variant="row" />}

      {loaded && rows.length === 0 && !refreshError && (
        <EmptyState icon={<Ghost size={40} aria-hidden="true" />} title="No requests yet">
          <p>Summon the endpoint from Try it and each request will show up here.</p>
        </EmptyState>
      )}

      {showTable && (
        <div className="table-wrap">
          <table className="table logs-table">
            <thead>
              <tr>
                <th scope="col">Time</th>
                <th scope="col">Status</th>
                <th scope="col" className="table__num">Latency</th>
                <th scope="col">Path</th>
                <th scope="col">Chaos</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((log) => (
                <tr key={log.id} className={freshIds.has(log.id) ? 'logs-row--new' : undefined}>
                  <td className="logs-cell--time" title={log.createdAt}>
                    {formatTime(log.createdAt)}
                  </td>
                  <td>
                    <StatusPill status={log.status} />
                  </td>
                  <td className={`table__num${log.latencyMs >= SLOW_MS ? ' logs-latency--slow' : ''}`}>
                    {log.latencyMs} ms
                  </td>
                  <td className="logs-cell--path" title={log.path}>
                    <span className="logs-path">{log.path}</span>
                  </td>
                  <td>
                    <ChaosChips tags={log.chaos} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {confirming && (
        <ConfirmDialog
          title="Clear logs?"
          message={`This permanently deletes all request logs for /${slug}.`}
          confirmLabel="Clear logs"
          danger
          busy={clearing}
          onConfirm={clear}
          onCancel={() => setConfirming(false)}
        />
      )}
    </div>
  );
}
