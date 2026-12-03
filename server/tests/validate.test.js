import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { validateSlug, validateSchema } from '../lib/validate.js';

const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

// Feature: ghost-api-backend, Property 13: Slug validation
// **Validates: Requirements 5.1**
test('Property 13: invalid or over-long slugs are rejected with 400 BAD_REQUEST', () => {
  const validSlug = fc
    .array(fc.stringMatching(/^[a-z0-9]{1,8}$/), { minLength: 1, maxLength: 5 })
    .map((parts) => parts.join('-'));
  const invalid = fc.oneof(
    fc.string({ maxLength: 60 }).filter((s) => !SLUG_RE.test(s) || s.length > 40),
    // well-formed but too long
    fc.stringMatching(/^[a-z0-9]{41,60}$/),
    // near-miss shapes
    validSlug.map((s) => `-${s}`),
    validSlug.map((s) => `${s}-`),
    validSlug.map((s) => s.replace('-', '--') + '--x'),
    validSlug.map((s) => s.toUpperCase() + 'A'),
  );

  fc.assert(
    fc.property(invalid, (s) => {
      assert.throws(
        () => validateSlug(s),
        (err) => err.status === 400 && err.code === 'BAD_REQUEST',
      );
    }),
    { numRuns: 100 },
  );

  // Sanity: valid slugs up to 40 chars are accepted.
  fc.assert(
    fc.property(validSlug.filter((s) => s.length <= 40), (s) => {
      assert.equal(validateSlug(s), s);
    }),
    { numRuns: 100 },
  );
});

// Feature: ghost-api-backend, Property 14: Invalid field names are always rejected
// **Validates: Requirements 5.2**
test('Property 14: field names not matching the pattern are rejected with 400 BAD_REQUEST', () => {
  const FIELD_RE = /^[A-Za-z_][A-Za-z0-9_]{0,39}$/;
  const invalidName = fc.oneof(
    fc.string({ maxLength: 60 }).filter((s) => !FIELD_RE.test(s)),
    fc.stringMatching(/^[A-Za-z_][A-Za-z0-9_]{40,50}$/),
    fc.stringMatching(/^[0-9][A-Za-z0-9_]{0,10}$/),
    fc.stringMatching(/^[A-Za-z_][A-Za-z0-9_]{0,5}[- .$][A-Za-z0-9_]{0,5}$/),
  );

  fc.assert(
    fc.property(invalidName, (name) => {
      const schema = {};
      Object.defineProperty(schema, name, {
        value: 'string',
        enumerable: true,
        configurable: true,
        writable: true,
      });
      assert.throws(
        () => validateSchema(schema),
        (err) => err.status === 400 && err.code === 'BAD_REQUEST',
      );
    }),
    { numRuns: 100 },
  );
});

// Feature: ghost-api-backend, Property 15: Reserved field names are always rejected
// **Validates: Requirements 5.3**
test('Property 15: schemas containing __proto__, constructor or prototype are rejected with 400 BAD_REQUEST', () => {
  const RESERVED = ['__proto__', 'constructor', 'prototype'];
  const otherField = fc
    .tuple(
      fc.stringMatching(/^[A-Za-z_][A-Za-z0-9_]{0,10}$/).filter((n) => !RESERVED.includes(n)),
      fc.constantFrom('id', 'string', 'EMAIL', 'Name', 'number'),
    );
  const isBad = (err) => err.status === 400 && err.code === 'BAD_REQUEST';

  fc.assert(
    fc.property(
      fc.constantFrom(...RESERVED),
      fc.constantFrom('string', 'id', 'EMAIL', 'bogus'),
      fc.array(otherField, { maxLength: 5 }),
      fc.nat({ max: 5 }),
      (reserved, type, others, pos) => {
        const entries = new Map(others);
        const list = [...entries];
        list.splice(Math.min(pos, list.length), 0, [reserved, type]);

        // Real own key via Object.defineProperty.
        const schema = {};
        for (const [k, v] of list) {
          Object.defineProperty(schema, k, {
            value: v,
            enumerable: true,
            configurable: true,
            writable: true,
          });
        }
        assert.throws(() => validateSchema(schema), isBad);

        // Real own key via JSON.parse.
        const json = '{' + list.map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(',') + '}';
        const parsed = JSON.parse(json);
        assert.ok(Object.prototype.hasOwnProperty.call(parsed, reserved));
        assert.throws(() => validateSchema(parsed), isBad);
      },
    ),
    { numRuns: 100 },
  );
});

// Feature: ghost-api-backend, Property 16: Malformed Schema shape is always rejected
// **Validates: Requirements 5.4**
test('Property 16: non-object, empty or over-20-field schemas are rejected with 400 BAD_REQUEST', () => {
  const isBad = (err) => err.status === 400 && err.code === 'BAD_REQUEST';
  const notObject = fc.oneof(
    fc.constant(null),
    fc.constant(undefined),
    fc.array(fc.jsonValue(), { maxLength: 5 }),
    fc.array(fc.constantFrom('string', 'id', 'email'), { minLength: 1, maxLength: 5 }),
    fc.string(),
    fc.integer(),
    fc.double({ noNaN: false }),
    fc.boolean(),
    fc.constant({}),
  );
  const tooMany = fc
    .integer({ min: 21, max: 40 })
    .chain((n) => fc.constantFrom('string', 'id', 'EMAIL', 'number').map((t) => [n, t]))
    .map(([n, t]) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`f${i}`, t])));

  fc.assert(
    fc.property(fc.oneof(notObject, tooMany), (value) => {
      assert.throws(() => validateSchema(value), isBad);
    }),
    { numRuns: 100 },
  );
});

// Feature: ghost-api-backend, Property 17: Unknown Field_Types are always rejected with guidance
// **Validates: Requirements 5.5**
test('Property 17: unknown type strings are rejected with 400 BAD_REQUEST and the full allowed list in details', async () => {
  const { FIELD_TYPES } = await import('../lib/validate.js');
  assert.equal(FIELD_TYPES.length, 26);
  const known = new Set(FIELD_TYPES.map((t) => t.toLowerCase()));
  const nearMiss = fc
    .tuple(fc.constantFrom(...FIELD_TYPES), fc.constantFrom('s', 'x', ' ', '_', '1'))
    .map(([t, suffix]) => t + suffix);
  const unknownType = fc
    .oneof(fc.string({ maxLength: 30 }), nearMiss, fc.constantFrom('', 'text', 'int', 'integer', 'bool'))
    .filter((s) => !known.has(s.toLowerCase()));

  fc.assert(
    fc.property(unknownType, fc.constantFrom('a', 'field_1', 'Title'), (type, fieldName) => {
      assert.throws(
        () => validateSchema({ id: 'id', [fieldName]: type }),
        (err) =>
          err.status === 400 &&
          err.code === 'BAD_REQUEST' &&
          Array.isArray(err.details?.allowedTypes) &&
          err.details.allowedTypes.length === 26 &&
          FIELD_TYPES.every((t) => err.details.allowedTypes.includes(t)),
      );
    }),
    { numRuns: 100 },
  );
});

// Feature: ghost-api-backend, Property 18: recordCount accepted iff integer 1-50
// **Validates: Requirements 5.6**
test('Property 18: validateRecordCount accepts a value iff it is an integer in 1..50, otherwise 400 BAD_REQUEST', async () => {
  const { validateRecordCount } = await import('../lib/validate.js');
  const isBad = (err) => err.status === 400 && err.code === 'BAD_REQUEST';
  const valid = fc.integer({ min: 1, max: 50 });
  const invalid = fc.oneof(
    fc.integer({ min: -1000, max: 0 }),
    fc.integer({ min: 51, max: 100000 }),
    fc.double({ noNaN: false }).filter((n) => !Number.isInteger(n)),
    fc.integer({ min: 1, max: 50 }).map((n) => String(n)),
    fc.string({ maxLength: 10 }),
    fc.constantFrom(null, undefined, true, false, [], {}, [5], NaN, Infinity, -Infinity),
  );

  fc.assert(
    fc.property(valid, (n) => {
      assert.doesNotThrow(() => validateRecordCount(n));
    }),
    { numRuns: 100 },
  );
  fc.assert(
    fc.property(invalid, (v) => {
      assert.throws(() => validateRecordCount(v), isBad);
    }),
    { numRuns: 100 },
  );
});

// Feature: ghost-api-backend, Property 19: Chaos ranges accepted iff in range
// **Validates: Requirements 5.7**
test('Property 19: validateChaos accepts delayMs iff integer 0-3000 and rates iff integer 0-100, otherwise 400 BAD_REQUEST', async () => {
  const { validateChaos } = await import('../lib/validate.js');
  const isBad = (err) => err.status === 400 && err.code === 'BAD_REQUEST';
  const notInt = fc.oneof(
    fc.double({ noNaN: false }).filter((n) => !Number.isInteger(n)),
    fc.string({ maxLength: 6 }),
    fc.constantFrom(null, true, false, [], {}, NaN, Infinity, -Infinity),
  );
  const badValue = (max) =>
    fc.oneof(
      fc.integer({ min: -100000, max: -1 }),
      fc.integer({ min: max + 1, max: max + 100000 }),
      notInt,
    );

  // Valid combinations are accepted and returned unchanged.
  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: 3000 }),
      fc.integer({ min: 0, max: 100 }),
      fc.integer({ min: 0, max: 100 }),
      (delayMs, errorRate, missingFieldRate) => {
        const chaos = { delayMs, errorRate, missingFieldRate };
        assert.deepEqual(validateChaos(chaos), chaos);
      },
    ),
    { numRuns: 100 },
  );

  // Any single out-of-range / non-integer value is rejected.
  fc.assert(
    fc.property(badValue(3000), (v) => {
      assert.throws(() => validateChaos({ delayMs: v }), isBad);
    }),
    { numRuns: 100 },
  );
  fc.assert(
    fc.property(fc.constantFrom('errorRate', 'missingFieldRate'), badValue(100), (key, v) => {
      assert.throws(() => validateChaos({ [key]: v }), isBad);
    }),
    { numRuns: 100 },
  );
});

// Feature: ghost-api-backend, Property 20: `name` length is enforced
// **Validates: Requirements 5.8**
test('Property 20: validateName accepts a value iff it is a non-empty string of at most 80 chars, otherwise 400 BAD_REQUEST', async () => {
  const { validateName } = await import('../lib/validate.js');
  const isBad = (err) => err.status === 400 && err.code === 'BAD_REQUEST';

  // Valid: 1-80 chars with at least one non-whitespace character.
  const valid = fc
    .tuple(fc.string({ maxLength: 40 }), fc.constantFrom('a', 'Z', '7', '_', 'ñ'), fc.string({ maxLength: 39 }))
    .map(([a, c, b]) => a + c + b)
    .filter((s) => s.length >= 1 && s.length <= 80);

  const invalid = fc.oneof(
    // too long
    fc.integer({ min: 81, max: 300 }).chain((n) => fc.constantFrom('a', 'x', ' ', 'é').map((c) => c.repeat(n))),
    // empty / whitespace-only
    fc.constantFrom('', ' ', '   ', '\t', '\n'),
    // non-strings
    fc.constantFrom(null, undefined, 0, 42, true, false, [], ['a'], {}, NaN),
    fc.integer(),
  );

  fc.assert(
    fc.property(valid, (s) => {
      assert.equal(validateName(s), s);
    }),
    { numRuns: 100 },
  );
  fc.assert(
    fc.property(invalid, (v) => {
      assert.throws(() => validateName(v), isBad);
    }),
    { numRuns: 100 },
  );

  // Boundary: exactly 80 accepted, 81 rejected.
  assert.doesNotThrow(() => validateName('a'.repeat(80)));
  assert.throws(() => validateName('a'.repeat(81)), isBad);
});

// Feature: ghost-api-backend, Property 21: Auto-generated slugs are always valid
// **Validates: Requirements 6.5**
test('Property 21: generateSlugFromName always returns a valid slug of at most 40 chars', async () => {
  const { generateSlugFromName } = await import('../lib/validate.js');
  const name = fc.oneof(
    fc.string({ maxLength: 120 }),
    fc.string({ unit: 'binary', maxLength: 120 }),
    fc.string({ unit: 'grapheme', maxLength: 60 }),
    fc.constantFrom('', ' ', '---', '!!!', 'ñandú café', '日本語', '😀😀'),
    fc.stringMatching(/^[a-z0-9]{41,80}$/),
    fc.stringMatching(/^[a-z0-9]{39} [a-z0-9 -]{0,20}$/),
  );

  fc.assert(
    fc.property(name, (n) => {
      const slug = generateSlugFromName(n);
      assert.match(slug, SLUG_RE);
      assert.ok(slug.length <= 40, `slug too long: ${slug.length}`);
    }),
    { numRuns: 100 },
  );
});
