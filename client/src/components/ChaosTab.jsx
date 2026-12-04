import { useState } from 'react';
import { Loader2, Save, Skull, Sparkles, Undo2 } from 'lucide-react';
import Slider from './Slider.jsx';
import Tooltip from './Tooltip.jsx';
import { useToast } from '../hooks/useToasts.js';
import { api } from '../lib/api.js';

const POSSESSED = { delayMs: 3000, errorRate: 100, missingFieldRate: 100 };
const PEACEFUL = { delayMs: 0, errorRate: 0, missingFieldRate: 0 };

function normalize(chaos) {
  const c = chaos || {};
  return {
    delayMs: Number(c.delayMs) || 0,
    errorRate: Number(c.errorRate) || 0,
    missingFieldRate: Number(c.missingFieldRate) || 0,
  };
}

const same = (a, b) =>
  a.delayMs === b.delayMs && a.errorRate === b.errorRate && a.missingFieldRate === b.missingFieldRate;

function intensityChips(d) {
  const chips = [];
  if (d.delayMs > 0) chips.push({ kind: 'delay', label: `delay ${d.delayMs}ms` });
  if (d.errorRate > 0) chips.push({ kind: 'error', label: `${d.errorRate}% errors` });
  if (d.missingFieldRate > 0) chips.push({ kind: 'missing', label: `${d.missingFieldRate}% missing fields` });
  return chips.length ? chips : [{ kind: 'none', label: 'calm: no chaos' }];
}

// Mounted with key={endpoint.slug}, so the draft reloads when the selection changes.
export default function ChaosTab({ endpoint, onSaved }) {
  const toast = useToast();
  const saved = normalize(endpoint.chaos);
  const [draft, setDraft] = useState(saved);
  const [saving, setSaving] = useState(false);

  const dirty = !same(draft, saved);
  const calm = same(draft, PEACEFUL);
  const set = (key) => (value) => setDraft((d) => ({ ...d, [key]: value }));

  async function save() {
    if (!dirty || saving) return;
    setSaving(true);
    try {
      const updated = await api.updateEndpoint(endpoint.slug, { chaos: draft });
      const next = normalize(updated.chaos);
      setDraft(next);
      onSaved?.(updated);
      toast.push(
        'success',
        same(next, PEACEFUL)
          ? `Chaos saved — ${endpoint.slug} is at peace`
          : `Chaos saved — ${endpoint.slug} is possessed`,
      );
    } catch (err) {
      toast.push('error', err?.message || 'Could not save chaos settings');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      className={`card chaos-form${calm ? '' : ' chaos-form--haunted'}`}
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <div className="row row--between">
        <div>
          <h2 style={{ fontSize: 18 }}>Chaos controls</h2>
          <p className="muted" style={{ fontSize: 13 }}>
            Make <code>/{endpoint.slug}</code> misbehave so your app can practise failing.
          </p>
        </div>
        <div className="chaos-form__presets">
          <Tooltip text="Max chaos: 3s delay, every request fails, every field vanishes" align="end">
            {(tipId) => (
              <button
                type="button"
                className="btn btn--possess"
                disabled={saving}
                aria-describedby={tipId}
                onClick={() => setDraft(POSSESSED)}
              >
                <Skull size={16} aria-hidden="true" />
                Possess it
              </button>
            )}
          </Tooltip>
          <Tooltip text="Turn all chaos off" align="start">
            {(tipId) => (
              <button
                type="button"
                className="btn btn--ghost"
                disabled={saving}
                aria-describedby={tipId}
                onClick={() => setDraft(PEACEFUL)}
              >
                <Sparkles size={16} aria-hidden="true" />
                Exorcise
              </button>
            )}
          </Tooltip>
        </div>
      </div>

      <div className="chaos-form__sliders">
        <Slider
          label="Response delay"
          tone="delay"
          unit="ms"
          min={0}
          max={3000}
          step={100}
          value={draft.delayMs}
          onChange={set('delayMs')}
          disabled={saving}
          help="Every response waits this long first. Good for testing spinners and timeouts."
        />
        <Slider
          label="Error rate"
          tone="error"
          value={draft.errorRate}
          step={5}
          onChange={set('errorRate')}
          disabled={saving}
          help="Share of requests that fail with a simulated 500, 502, 503 or 429."
        />
        <Slider
          label="Missing-field rate"
          tone="missing"
          value={draft.missingFieldRate}
          step={5}
          onChange={set('missingFieldRate')}
          disabled={saving}
          help="Chance each field is dropped from a record. Ids are never removed."
        />
      </div>

      <div className="chaos-form__intensity" aria-live="polite">
        <span className="muted">Intensity</span>
        <span className="chips">
          {intensityChips(draft).map((c) => (
            <span key={c.kind} className={`chip chip--${c.kind}`}>
              {c.label}
            </span>
          ))}
        </span>
      </div>

      <div className="chaos-form__actions">
        {dirty && (
          <span className="badge badge--dirty chaos-form__dirty" role="status">
            Unsaved changes
          </span>
        )}
        <button type="button" className="btn btn--ghost" disabled={!dirty || saving} onClick={() => setDraft(saved)}>
          <Undo2 size={16} aria-hidden="true" />
          Reset to saved
        </button>
        <button type="submit" className="btn btn--primary" disabled={!dirty || saving}>
          {saving ? (
            <>
              <Loader2 size={16} className="spin" aria-hidden="true" />
              Saving…
            </>
          ) : (
            <>
              <Save size={16} aria-hidden="true" />
              Save
            </>
          )}
        </button>
      </div>
    </form>
  );
}
