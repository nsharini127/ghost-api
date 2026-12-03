// Mirrors server/lib/validate.js and server/config.js LIMITS.
export const SLUG_MAX_LEN = 40;
export const MAX_FIELDS = 20;
export const MAX_RECORDS = 50;
export const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const FIELD_NAME_RE = /^[A-Za-z_][A-Za-z0-9_]{0,39}$/;
export const RESERVED_FIELD_NAMES = Object.freeze(['__proto__', 'constructor', 'prototype']);

// Returns an error message, or null when valid.
export function validateSlug(slug) {
  if (typeof slug !== 'string' || slug.length === 0) return 'Slug is required.';
  if (slug.length > SLUG_MAX_LEN) return `Slug must be at most ${SLUG_MAX_LEN} characters.`;
  if (!SLUG_RE.test(slug)) {
    return 'Use lowercase letters, digits and single hyphens (no leading or trailing hyphen).';
  }
  return null;
}

// Same algorithm as the backend generateSlugFromName, but returns '' instead of a fallback.
export function suggestSlug(name) {
  return String(name ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, SLUG_MAX_LEN)
    .replace(/-+$/g, '');
}

// allNames: every field name in the form (including this one). Returns message or null.
export function validateFieldName(name, allNames = []) {
  if (typeof name !== 'string' || name.length === 0) return 'Field name is required.';
  if (RESERVED_FIELD_NAMES.includes(name)) return `"${name}" is a reserved name.`;
  if (!FIELD_NAME_RE.test(name)) {
    return 'Use letters, digits and underscores, starting with a letter or underscore (max 40).';
  }
  const count = allNames.filter((n) => n === name).length;
  if (count > 1) return 'Duplicate field name.';
  return null;
}

// n may be a number or numeric string from an input. Returns message or null.
export function validateRecordCount(n) {
  let num = n;
  if (typeof n === 'string') num = n.trim() === '' ? NaN : Number(n);
  if (typeof num !== 'number' || !Number.isInteger(num) || num < 1 || num > MAX_RECORDS) {
    return `Record count must be a whole number from 1 to ${MAX_RECORDS}.`;
  }
  return null;
}

// rows: [{ key, name, type }]. Returns { valid, rowErrors: (string|null)[], error: string|null }.
export function validateSchemaRows(rows) {
  const list = Array.isArray(rows) ? rows : [];
  const names = list.map((r) => r.name);
  const rowErrors = list.map((r) => validateFieldName(r.name, names));
  let error = null;
  if (list.length === 0) error = 'Add at least one field.';
  else if (list.length > MAX_FIELDS) error = `At most ${MAX_FIELDS} fields.`;
  else if (list.some((r) => !r.type)) error = 'Choose a type for every field.';
  const valid = error === null && rowErrors.every((e) => e === null);
  return { valid, rowErrors, error };
}
