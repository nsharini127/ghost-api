import { useId, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import SchemaBuilder from './SchemaBuilder.jsx';
import { useFocusTrap } from '../hooks/useFocusTrap.js';
import { api } from '../lib/api.js';
import { TEMPLATES, templateRows, uniqueTemplateIdentity } from '../lib/templates.js';
import {
  MAX_RECORDS,
  SLUG_MAX_LEN,
  suggestSlug,
  validateRecordCount,
  validateSchemaRows,
  validateSlug,
} from '../lib/validators.js';

const NAME_MAX = 80;
let rowCounter = 0;
const newRow = (name = '', type = 'string') => ({ key: `row-${++rowCounter}`, name, type });
const defaultRows = () => [newRow('id', 'id'), newRow('name', 'name'), newRow('email', 'email')];

// Mounted only while open. fieldTypes: { status, types }.
export default function CreateModal({ fieldTypes, existingSlugs = [], onClose, onCreated }) {
  const ref = useRef(null);
  const titleId = useId();
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [recordCount, setRecordCount] = useState('10');
  const [rows, setRows] = useState(defaultRows);
  const [templateId, setTemplateId] = useState(null);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState(null); // { message, allowedTypes, code }

  const requestClose = () => {
    if (!busy) onClose();
  };
  useFocusTrap(ref, { onEscape: requestClose });

  const schemaCheck = useMemo(() => validateSchemaRows(rows), [rows]);
  const slugError = validateSlug(slug);
  const countError = validateRecordCount(recordCount);
  const nameEmpty = name.trim().length === 0;
  const conflict = submitError?.code === 'CONFLICT';
  const showSlugError = slug !== '' || slugEdited ? slugError : null;
  const valid = !nameEmpty && !slugError && !countError && schemaCheck.valid && fieldTypes.status === 'ready';

  const onNameChange = (value) => {
    setName(value);
    if (!slugEdited) setSlug(suggestSlug(value));
    if (conflict) setSubmitError(null);
  };

  const onSlugChange = (value) => {
    setSlugEdited(true);
    setSlug(value);
    if (conflict) setSubmitError(null);
  };

  const applyTemplate = (template) => {
    const identity =
      template.id === 'blank'
        ? { name: template.name, slug: suggestSlug(template.name) }
        : uniqueTemplateIdentity({ name: template.name, slug: suggestSlug(template.name) }, existingSlugs);
    setTemplateId(template.id);
    setName(identity.name);
    if (!slugEdited) setSlug(identity.slug);
    // New row keys also reset the per-row touched state in SchemaBuilder.
    setRows(templateRows(template, () => `row-${++rowCounter}`));
    setSubmitAttempted(false);
    setSubmitError(null);
  };

  const focusFirstInvalid = () => {
    const root = ref.current;
    if (!root) return;
    let id = null;
    if (nameEmpty) id = 'create-name';
    else if (slugError) id = 'create-slug';
    else if (countError) id = 'create-count';
    else {
      const idx = schemaCheck.rowErrors.findIndex((err) => err);
      if (idx >= 0) id = `${rows[idx].key}-name`;
    }
    root.querySelector(id ? `#${id}` : '.schema-builder')?.focus?.();
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (!valid) {
      setSubmitAttempted(true);
      focusFirstInvalid();
      return;
    }
    setBusy(true);
    setSubmitError(null);
    try {
      const schema = Object.fromEntries(rows.map((r) => [r.name, r.type]));
      const created = await api.createEndpoint({
        name: name.trim(),
        slug,
        schema,
        recordCount: Number(recordCount),
      });
      onCreated(created);
    } catch (err) {
      setSubmitError({
        code: err?.code,
        message: err?.message || 'Could not create endpoint.',
        allowedTypes: Array.isArray(err?.details?.allowedTypes) ? err.details.allowedTypes : null,
      });
      setBusy(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      <form
        ref={ref}
        className="modal modal--lg"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onSubmit={onSubmit}
        noValidate
      >
        <div className="modal__header">
          <h2 className="modal__title" id={titleId}>
            Summon a new endpoint
          </h2>
          <button
            type="button"
            className="btn btn--icon"
            onClick={requestClose}
            disabled={busy}
            aria-label="Close dialog"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="modal__body">
          <div className="field">
            <span className="field__label" id="create-templates-label">
              Start from:
            </span>
            <div className="template-picks" role="group" aria-labelledby="create-templates-label">
              {TEMPLATES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className="template-pick"
                  aria-pressed={templateId === t.id ? 'true' : 'false'}
                  onClick={() => applyTemplate(t)}
                  disabled={busy}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <label className="field__label" htmlFor="create-name">
              Name
            </label>
            <input
              id="create-name"
              className="input"
              value={name}
              onChange={(e) => onNameChange(e.target.value)}
              placeholder="Users"
              maxLength={NAME_MAX}
              autoComplete="off"
              disabled={busy}
              aria-invalid={submitAttempted && nameEmpty ? 'true' : 'false'}
              aria-describedby={submitAttempted && nameEmpty ? 'create-name-error' : undefined}
            />
            {submitAttempted && nameEmpty && (
              <span className="field__error" id="create-name-error">
                Name is required.
              </span>
            )}
          </div>

          <div className="field">
            <label className="field__label" htmlFor="create-slug">
              Slug
            </label>
            <input
              id="create-slug"
              className="input input--mono"
              value={slug}
              onChange={(e) => onSlugChange(e.target.value)}
              placeholder="users"
              maxLength={SLUG_MAX_LEN + 10}
              spellCheck={false}
              autoComplete="off"
              disabled={busy}
              aria-invalid={showSlugError || conflict ? 'true' : 'false'}
              aria-describedby={`create-slug-help${showSlugError || conflict ? ' create-slug-error' : ''}`}
            />
            <span id="create-slug-help" className="field__hint mono">
              /api/mock/{slug || '<slug>'}
            </span>
            {showSlugError && (
              <span className="field__error" id="create-slug-error">
                {showSlugError}
              </span>
            )}
            {!showSlugError && conflict && (
              <span className="field__error" id="create-slug-error">
                That slug is already taken. Pick another one.
              </span>
            )}
          </div>

          <div className="field">
            <label className="field__label" htmlFor="create-count">
              Record count
            </label>
            <input
              id="create-count"
              className="input input--count"
              type="number"
              min={1}
              max={MAX_RECORDS}
              step={1}
              value={recordCount}
              onChange={(e) => setRecordCount(e.target.value)}
              disabled={busy}
              aria-invalid={countError ? 'true' : 'false'}
              aria-describedby={countError ? 'create-count-error' : undefined}
            />
            {countError && (
              <span className="field__error" id="create-count-error">
                {countError}
              </span>
            )}
          </div>

          <SchemaBuilder
            rows={rows}
            rowErrors={schemaCheck.rowErrors}
            error={schemaCheck.error}
            fieldTypes={fieldTypes}
            onChange={setRows}
            onAdd={() => setRows((prev) => [...prev, newRow()])}
            disabled={busy}
            showRequired={submitAttempted}
          />

          {submitError && (
            <div className="notice notice--error" role="alert">
              <div>{submitError.message}</div>
              {submitError.allowedTypes && (
                <div className="field__hint">Allowed types: {submitError.allowedTypes.join(', ')}</div>
              )}
            </div>
          )}
        </div>

        <div className="modal__footer">
          <button type="button" className="btn btn--ghost" onClick={requestClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn btn--primary" disabled={busy} aria-disabled={!valid || busy} aria-busy={busy}>
            {busy ? 'Summoning…' : 'Create endpoint'}
          </button>
        </div>
      </form>
    </div>
  );
}
