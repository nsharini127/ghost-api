import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { generateRecords } from '../lib/generator.js';
import { FIELD_TYPES, validateSchema } from '../lib/validate.js';

// Feature: ghost-api-backend, Property 7: Every Field_Type generates a non-null value
// **Validates: Requirements 4.1**
test('Property 7: every Field_Type generates a non-null value', () => {
  assert.equal(FIELD_TYPES.length, 26);
  fc.assert(
    fc.property(
      fc.constantFrom(...FIELD_TYPES),
      fc.string({ maxLength: 20 }),
      fc.boolean(),
      (type, slug, fresh) => {
        const [record] = generateRecords({ value: type }, 1, { slug, fresh });
        assert.notEqual(record.value, null);
        assert.notEqual(record.value, undefined);
      },
    ),
    { numRuns: 100 },
  );
});

// Feature: ghost-api-backend, Property 9: Seeded generation is deterministic
// **Validates: Requirements 4.3, 4.4, 4.8**
test('Property 9: seeded generation is deterministic', () => {
  const schemaArb = fc.dictionary(
    fc.stringMatching(/^[A-Za-z_][A-Za-z0-9_]{0,10}$/).filter(
      (k) => !['__proto__', 'constructor', 'prototype'].includes(k),
    ),
    fc.constantFrom(...FIELD_TYPES),
    { minKeys: 1, maxKeys: 8 },
  );
  fc.assert(
    fc.property(
      fc.string({ maxLength: 20 }),
      schemaArb,
      fc.integer({ min: 1, max: 10 }),
      (slug, schema, count) => {
        const a = generateRecords(schema, count, { slug });
        const b = generateRecords(schema, count, { slug, fresh: false });
        assert.deepEqual(a, b);
        assert.equal(JSON.stringify(a), JSON.stringify(b));
      },
    ),
    { numRuns: 100 },
  );
});

test('Property 9: date fields are identical across generations regardless of the real clock', (t) => {
  const schema = { d: 'date' };
  const first = generateRecords(schema, 5, { slug: 'dates' });
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2035-06-15T00:00:00Z') });
  const second = generateRecords(schema, 5, { slug: 'dates' });
  assert.deepEqual(first, second);
});

// Feature: ghost-api-backend, Property 10: Seeded generation has the first-N-prefix property
// **Validates: Requirements 4.5**
test('Property 10: first N records of an M-record generation equal the N-record generation', () => {
  const schemaArb = fc.dictionary(
    fc.stringMatching(/^[A-Za-z_][A-Za-z0-9_]{0,10}$/).filter(
      (k) => !['__proto__', 'constructor', 'prototype'].includes(k),
    ),
    fc.constantFrom(...FIELD_TYPES),
    { minKeys: 1, maxKeys: 8 },
  );
  fc.assert(
    fc.property(
      fc.string({ maxLength: 20 }),
      schemaArb,
      fc.integer({ min: 1, max: 30 }),
      fc.integer({ min: 1, max: 20 }),
      (slug, schema, n, extra) => {
        const m = n + extra;
        const small = generateRecords(schema, n, { slug });
        const large = generateRecords(schema, m, { slug });
        assert.deepEqual(large.slice(0, n), small);
      },
    ),
    { numRuns: 100 },
  );
});

// Feature: ghost-api-backend, Property 11: Generated id field equals 1-based position
// **Validates: Requirements 4.7**
test('Property 11: id-type fields equal the 1-based record position', () => {
  const nameArb = fc.stringMatching(/^[A-Za-z_][A-Za-z0-9_]{0,10}$/).filter(
    (k) => !['__proto__', 'constructor', 'prototype'].includes(k),
  );
  const schemaArb = fc
    .tuple(
      fc.dictionary(nameArb, fc.constantFrom(...FIELD_TYPES), { minKeys: 0, maxKeys: 7 }),
      nameArb,
      fc.constantFrom('id', 'ID', 'Id'),
    )
    .map(([rest, idName, idType]) => ({ ...rest, [idName]: idType }));
  fc.assert(
    fc.property(
      fc.string({ maxLength: 20 }),
      fc.boolean(),
      schemaArb,
      fc.integer({ min: 1, max: 50 }),
      (slug, fresh, schema, count) => {
        const idNames = Object.keys(schema).filter((k) => schema[k].toLowerCase() === 'id');
        assert.ok(idNames.length >= 1);
        const records = generateRecords(schema, count, { slug, fresh });
        assert.equal(records.length, count);
        records.forEach((record, i) => {
          for (const name of idNames) assert.equal(record[name], i + 1);
        });
      },
    ),
    { numRuns: 100 },
  );
});

// Feature: ghost-api-backend, Property 12: Record fields follow Schema order
// **Validates: Requirements 4.9**
test('Property 12: every record\'s keys follow Schema field order', () => {
  const nameArb = fc.stringMatching(/^[A-Za-z_][A-Za-z0-9_]{0,10}$/).filter(
    (k) => !['__proto__', 'constructor', 'prototype'].includes(k),
  );
  const schemaArb = fc
    .uniqueArray(fc.tuple(nameArb, fc.constantFrom(...FIELD_TYPES)), {
      minLength: 1,
      maxLength: 10,
      selector: ([name]) => name,
    })
    .map((entries) => Object.fromEntries(entries));
  fc.assert(
    fc.property(
      fc.string({ maxLength: 20 }),
      fc.boolean(),
      schemaArb,
      fc.integer({ min: 1, max: 20 }),
      (slug, fresh, schema, count) => {
        const expected = Object.keys(schema);
        const records = generateRecords(schema, count, { slug, fresh });
        assert.equal(records.length, count);
        for (const record of records) {
          assert.deepEqual(Object.keys(record), expected);
        }
      },
    ),
    { numRuns: 100 },
  );
});

// Feature: ghost-api-backend, Property 8: Field_Type resolution and storage are case-insensitive
// **Validates: Requirements 4.2, 5.10**
test('Property 8: any casing of a Field_Type resolves to the same generator and is stored canonically', () => {
  const nameArb = fc.stringMatching(/^[A-Za-z_][A-Za-z0-9_]{0,10}$/).filter(
    (k) => !['__proto__', 'constructor', 'prototype'].includes(k),
  );
  // A random per-character casing of a canonical type name.
  const casedArb = (type) =>
    fc
      .array(fc.boolean(), { minLength: type.length, maxLength: type.length })
      .map((flags) =>
        [...type].map((ch, i) => (flags[i] ? ch.toUpperCase() : ch.toLowerCase())).join(''),
      );
  const entryArb = fc
    .constantFrom(...FIELD_TYPES)
    .chain((type) => casedArb(type).map((cased) => ({ type, cased })));
  const schemaArb = fc.uniqueArray(fc.tuple(nameArb, entryArb), {
    minLength: 1,
    maxLength: 10,
    selector: ([name]) => name,
  });

  fc.assert(
    fc.property(fc.string({ maxLength: 20 }), schemaArb, (slug, entries) => {
      const casedSchema = Object.fromEntries(entries.map(([n, e]) => [n, e.cased]));
      const canonicalSchema = Object.fromEntries(entries.map(([n, e]) => [n, e.type]));

      // Same canonical generator: identical seeded output.
      assert.deepEqual(
        generateRecords(casedSchema, 3, { slug }),
        generateRecords(canonicalSchema, 3, { slug }),
      );

      // The validator stores canonical casing and preserves field order.
      const stored = validateSchema(casedSchema);
      assert.deepEqual(stored, canonicalSchema);
      assert.deepEqual(Object.keys(stored), Object.keys(casedSchema));
    }),
    { numRuns: 100 },
  );
});

// Feature: ghost-api-backend, Property 33: image values are picsum.photos URLs and deterministic
// **Validates: Requirements 4.1, 4.3, 4.4, 4.10**
test('Property 33: image values are seeded picsum.photos URLs without a query string', () => {
  const pattern = /^https:\/\/picsum\.photos\/seed\/[^/]+\/\d+\/\d+$/;
  fc.assert(
    fc.property(fc.string({ maxLength: 20 }), fc.integer({ min: 1, max: 50 }), (slug, count) => {
      const a = generateRecords({ pic: 'image' }, count, { slug });
      const b = generateRecords({ pic: 'image' }, count, { slug, fresh: false });
      for (const record of a) assert.match(record.pic, pattern);
      assert.deepEqual(a, b);
    }),
    { numRuns: 100 },
  );
});
