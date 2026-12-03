import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { rollError, applyFieldRemoval, buildChaosTags } from '../lib/chaos.js';

const RUNS = { numRuns: 100 };

// Feature: ghost-api-backend, Property 29: Error roll fires exactly when the draw is within the configured rate
// **Validates: Requirements 9.3, 9.4, 9.5, 9.6**
test('Property 29: rollError fires iff draw < errorRate/100, with a well-formed simulated error', () => {
  const draw = fc.double({ min: 0, max: 1, noNaN: true, maxExcluded: true });
  fc.assert(
    fc.property(fc.integer({ min: 0, max: 100 }), draw, draw, (errorRate, d1, d2) => {
      const draws = [d1, d2];
      let i = 0;
      const rng = () => draws[Math.min(i++, draws.length - 1)];
      const result = rollError({ errorRate }, rng);
      const shouldFire = d1 < errorRate / 100;

      if (!shouldFire) {
        assert.equal(result, null);
        return;
      }
      assert.notEqual(result, null);
      assert.ok([500, 502, 503, 429].includes(result.status));
      assert.equal(typeof result.body.error.code, 'string');
      assert.equal(typeof result.body.error.message, 'string');
      assert.equal(result.body.error.simulated, true);
    }),
    RUNS,
  );
});

test('Property 29: errorRate 100 always errors, errorRate 0 never errors', () => {
  const draw = fc.double({ min: 0, max: 1, noNaN: true, maxExcluded: true });
  fc.assert(
    fc.property(draw, draw, (d1, d2) => {
      const mk = () => {
        const draws = [d1, d2];
        let i = 0;
        return () => draws[Math.min(i++, draws.length - 1)];
      };
      assert.notEqual(rollError({ errorRate: 100 }, mk()), null);
      assert.equal(rollError({ errorRate: 0 }, mk()), null);
    }),
    RUNS,
  );
});

// Feature: ghost-api-backend, Property 30: Field removal matches the configured rate, except `id` fields
// **Validates: Requirements 9.7, 9.8, 9.9**
test('Property 30: applyFieldRemoval removes a non-id field iff its draw < rate/100, never id fields', () => {
  const draw = fc.double({ min: 0, max: 1, noNaN: true, maxExcluded: true });
  const typeArb = fc.constantFrom('id', 'ID', 'string', 'name', 'email', 'number');
  const schemaArb = fc
    .uniqueArray(fc.stringMatching(/^[a-z][a-z0-9]{0,7}$/), { minLength: 1, maxLength: 8 })
    .chain((names) =>
      fc.array(typeArb, { minLength: names.length, maxLength: names.length }).map((types) => {
        const schema = {};
        names.forEach((n, i) => { schema[n] = types[i]; });
        return schema;
      }),
    );

  fc.assert(
    fc.property(
      schemaArb,
      fc.integer({ min: 1, max: 5 }),
      fc.integer({ min: 0, max: 100 }),
      fc.array(draw, { minLength: 50, maxLength: 50 }),
      (schema, recordCount, rate, draws) => {
        const keys = Object.keys(schema);
        const isId = (k) => schema[k].toLowerCase() === 'id';
        const records = Array.from({ length: recordCount }, (_, r) => {
          const rec = {};
          for (const k of keys) rec[k] = `${k}-${r}`;
          return rec;
        });

        let i = 0;
        const rng = () => draws[i++ % draws.length];
        const { records: out, removedCount } = applyFieldRemoval(records, schema, { missingFieldRate: rate }, rng);

        // Replay the expected draws: one per non-id field per record, in order.
        let j = 0;
        let expectedRemoved = 0;
        assert.equal(out.length, records.length);
        records.forEach((rec, r) => {
          for (const k of keys) {
            if (isId(k)) {
              assert.ok(Object.hasOwn(out[r], k), 'id field must never be removed');
              continue;
            }
            const d = draws[j++ % draws.length];
            const shouldRemove = d < rate / 100;
            if (shouldRemove) expectedRemoved++;
            assert.equal(Object.hasOwn(out[r], k), !shouldRemove);
            if (!shouldRemove) assert.equal(out[r][k], rec[k]);
          }
        });
        assert.equal(removedCount, expectedRemoved);

        if (rate === 100) {
          for (const rec of out) {
            for (const k of Object.keys(rec)) assert.ok(isId(k));
          }
        }
      },
    ),
    RUNS,
  );
});

// Feature: ghost-api-backend, Property 31: Chaos tag formatting is correct for every combination
// **Validates: Requirements 9.10**
test('Property 31: buildChaosTags yields "none" or exactly the applied tags, in order, joined by ", "', () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: 3000 }),
      fc.option(fc.constantFrom(500, 502, 503, 429), { nil: null }),
      fc.integer({ min: 0, max: 1000 }),
      (delayMs, errorStatus, missingCount) => {
        const expected = [];
        if (delayMs > 0) expected.push(`delay=${delayMs}ms`);
        if (errorStatus !== null) expected.push(`error=${errorStatus}`);
        if (missingCount > 0) expected.push(`missing=${missingCount}`);

        const result = buildChaosTags({ delayMs, errorStatus, missingCount });
        if (expected.length === 0) {
          assert.equal(result, 'none');
        } else {
          assert.equal(result, expected.join(', '));
          assert.notEqual(result, 'none');
        }
      },
    ),
    RUNS,
  );
});
