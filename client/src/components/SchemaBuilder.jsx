import { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { MAX_FIELDS } from '../lib/validators.js';

// Controlled editor for an ordered list of { key, name, type } rows.
// fieldTypes: { status: 'loading'|'ready'|'error', types: [{ type, example }] }
export default function SchemaBuilder({ rows, rowErrors, error, fieldTypes, onChange, onAdd, disabled, showRequired = false }) {
  const [touched, setTouched] = useState({}); // row key -> true after the name input lost focus
  const { status, types } = fieldTypes;
  const exampleFor = (type) => types.find((t) => t.type === type)?.example;
  const atLimit = rows.length >= MAX_FIELDS;

  const update = (index, patch) =>
    onChange(rows.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  const remove = (index) => onChange(rows.filter((_, i) => i !== index));
  const move = (index, delta) => {
    const target = index + delta;
    if (target < 0 || target >= rows.length) return;
    const next = rows.slice();
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  };

  return (
    <fieldset className="schema-builder" disabled={disabled}>
      <legend className="field__label">
        Schema <span className="muted">({rows.length}/{MAX_FIELDS} fields)</span>
      </legend>

      {status === 'loading' && <p className="field__hint">Loading field types…</p>}
      {status === 'error' && (
        <p className="field__error" role="alert">
          Could not load field types. Close this dialog and try again.
        </p>
      )}

      <ul className="schema-builder__list">
        {rows.map((row, i) => {
          const rawError = rowErrors[i];
          const rowError = rawError && (row.name !== '' || showRequired || touched[row.key]) ? rawError : null;
          const example = exampleFor(row.type);
          const errId = `${row.key}-err`;
          return (
            <li key={row.key} className="schema-row">
              <div className="field">
                <input
                  id={`${row.key}-name`}
                  className="input input--mono"
                  value={row.name}
                  onChange={(e) => update(i, { name: e.target.value })}
                  onBlur={() => setTouched((t) => (t[row.key] ? t : { ...t, [row.key]: true }))}
                  placeholder="fieldName"
                  maxLength={40}
                  spellCheck={false}
                  autoComplete="off"
                  aria-label={`Field ${i + 1} name`}
                  aria-invalid={rowError ? 'true' : 'false'}
                  aria-describedby={rowError ? errId : undefined}
                />
                {rowError && (
                  <span className="field__error" id={errId}>
                    {rowError}
                  </span>
                )}
              </div>
              <div className="field">
                <select
                  className="select"
                  value={row.type}
                  onChange={(e) => update(i, { type: e.target.value })}
                  aria-label={`Field ${i + 1} type`}
                  disabled={status !== 'ready'}
                >
                  {status !== 'ready' && <option value={row.type}>{row.type}</option>}
                  {types.map((t) => (
                    <option key={t.type} value={t.type}>
                      {t.type}
                    </option>
                  ))}
                </select>
                {example !== undefined && example !== null && example !== '' && (
                  <span className="field__hint schema-row__example" title={String(example)}>
                    e.g. {String(example)}
                  </span>
                )}
              </div>
              <div className="schema-row__actions">
                <button
                  type="button"
                  className="btn btn--icon"
                  onClick={() => move(i, -1)}
                  disabled={i === 0}
                  aria-label={`Move field ${row.name || i + 1} up`}
                >
                  <ArrowUp size={16} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="btn btn--icon"
                  onClick={() => move(i, 1)}
                  disabled={i === rows.length - 1}
                  aria-label={`Move field ${row.name || i + 1} down`}
                >
                  <ArrowDown size={16} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="btn btn--icon btn--danger"
                  onClick={() => remove(i)}
                  aria-label={`Remove field ${row.name || i + 1}`}
                >
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      {error && (
        <p className="field__error" role="alert">
          {error}
        </p>
      )}

      <div className="row">
        <button
          type="button"
          className="btn btn--ghost btn--sm"
          onClick={onAdd}
          disabled={atLimit || disabled}
        >
          <Plus size={14} aria-hidden="true" /> Add field
        </button>
        {atLimit && <span className="field__hint">Field limit reached.</span>}
      </div>
    </fieldset>
  );
}
