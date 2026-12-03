import { HttpError } from './errors.js';
import { LIMITS } from '../config.js';
// Canonical Field_Types, in display order.
export const FIELD_TYPES = Object.freeze([
  'id',
  'uuid',
  'string',
  'number',
  'boolean',
  'name',
  'firstName',
  'lastName',
  'username',
  'email',
  'phone',
  'avatar',
  'image',
  'url',
  'address',
  'city',
  'country',
  'company',
  'jobTitle',
  'product',
  'price',
  'rating',
  'date',
  'sentence',
  'paragraph',
  'color',
]);

const bad = (message, details) => new HttpError(400, 'BAD_REQUEST', message, details);

const CANONICAL_BY_LOWER = new Map(FIELD_TYPES.map((t) => [t.toLowerCase(), t]));

const isPlainObject = (v) =>
  v !== null && typeof v === 'object' && !Array.isArray(v);

const isIntInRange = (v, min, max) =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

export function validateSlug(slug) {
  if (
    typeof slug !== 'string' ||
    slug.length === 0 ||
    slug.length > LIMITS.SLUG_MAX_LEN ||
    !LIMITS.SLUG_RE.test(slug)
  ) {
    throw bad(
      `slug must be lowercase letters, digits and single hyphens, 1-${LIMITS.SLUG_MAX_LEN} characters`,
    );
  }
  return slug;
}

export function generateSlugFromName(name) {
  const base = String(name ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, LIMITS.SLUG_MAX_LEN)
    .replace(/-+$/g, '');
  return base || 'endpoint';
}

export function validateName(name) {
  if (typeof name !== 'string' || name.trim().length === 0) {
    throw bad('name is required and must not be empty');
  }
  if (name.length > LIMITS.NAME_MAX_LEN) {
    throw bad(`name must be at most ${LIMITS.NAME_MAX_LEN} characters`);
  }
  return name;
}

export function validateSchema(schema) {
  if (!isPlainObject(schema)) {
    throw bad('schema must be a non-empty object mapping field names to types');
  }
  const names = Object.keys(schema);
  if (names.length === 0) throw bad('schema must have at least one field');
  if (names.length > LIMITS.MAX_FIELDS) {
    throw bad(`schema must have at most ${LIMITS.MAX_FIELDS} fields`);
  }
  const entries = [];
  for (const fieldName of names) {
    if (LIMITS.RESERVED_FIELD_NAMES.includes(fieldName)) {
      throw bad(`field name "${fieldName}" is reserved`);
    }
    if (!LIMITS.FIELD_NAME_RE.test(fieldName)) {
      throw bad(
        `invalid field name "${fieldName}": use letters, digits and underscores, starting with a letter or underscore, max 40 characters`,
      );
    }
    const raw = schema[fieldName];
    const canonical =
      typeof raw === 'string' ? CANONICAL_BY_LOWER.get(raw.toLowerCase()) : undefined;
    if (!canonical) {
      throw bad(`unknown type for field "${fieldName}"`, { allowedTypes: [...FIELD_TYPES] });
    }
    entries.push([fieldName, canonical]);
  }
  // fromEntries defines own properties, so no key can touch the prototype.
  return Object.fromEntries(entries);
}

export function validateRecordCount(n) {
  if (!isIntInRange(n, 1, LIMITS.MAX_RECORDS)) {
    throw bad(`recordCount must be an integer from 1 to ${LIMITS.MAX_RECORDS}`);
  }
  return n;
}

export function validateChaos(chaos) {
  if (!isPlainObject(chaos)) throw bad('chaos must be an object');
  const out = {};
  if (chaos.delayMs !== undefined) {
    const { MIN, MAX } = LIMITS.DELAY_MS;
    if (!isIntInRange(chaos.delayMs, MIN, MAX)) {
      throw bad(`delayMs must be an integer from ${MIN} to ${MAX}`);
    }
    out.delayMs = chaos.delayMs;
  }
  for (const key of ['errorRate', 'missingFieldRate']) {
    if (chaos[key] === undefined) continue;
    const { MIN, MAX } = LIMITS.RATE_PCT;
    if (!isIntInRange(chaos[key], MIN, MAX)) {
      throw bad(`${key} must be an integer from ${MIN} to ${MAX}`);
    }
    out[key] = chaos[key];
  }
  return out;
}
