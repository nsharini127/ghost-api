import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { createMemoryRepo, DuplicateSlugError } from '../repo/memory.js';

const slugArb = fc
  .array(fc.stringMatching(/^[a-z0-9]{1,8}$/), { minLength: 1, maxLength: 4 })
  .map((parts) => parts.join('-'));

const endpointArb = fc.record({
  name: fc.string({ minLength: 1, maxLength: 30 }),
  schema: fc.dictionary(fc.stringMatching(/^[A-Za-z_][A-Za-z0-9_]{0,10}$/), fc.constantFrom('id', 'name', 'email', 'string'), {
    minKeys: 1,
    maxKeys: 5,
  }),
  recordCount: fc.integer({ min: 1, max: 50 }),
  chaos: fc.record({
    delayMs: fc.integer({ min: 0, max: 3000 }),
    errorRate: fc.integer({ min: 0, max: 100 }),
    missingFieldRate: fc.integer({ min: 0, max: 100 }),
  }),
});

// Feature: ghost-api-backend, Property 1: Duplicate slug is always rejected
// **Validates: Requirements 2.5**
test('Property 1: createEndpoint rejects a slug that already exists', async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.uniqueArray(slugArb, { minLength: 0, maxLength: 4 }),
      slugArb,
      endpointArb,
      endpointArb,
      async (others, slug, first, second) => {
        const repo = createMemoryRepo();
        for (const s of others) {
          if (s !== slug) await repo.createEndpoint({ ...first, slug: s });
        }
        await repo.createEndpoint({ ...first, slug });
        const countBefore = await repo.countEndpoints();
        const before = await repo.getEndpointBySlug(slug);

        await assert.rejects(
          () => repo.createEndpoint({ ...second, slug }),
          (err) => err instanceof DuplicateSlugError,
        );

        assert.equal(await repo.countEndpoints(), countBefore);
        assert.deepEqual(await repo.getEndpointBySlug(slug), before);
      },
    ),
    { numRuns: 100 },
  );
});

// Feature: ghost-api-backend, Property 2: Endpoint listing is newest-first
// **Validates: Requirements 2.6**
test('Property 2: listEndpoints returns endpoints newest first', async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.uniqueArray(slugArb, { minLength: 0, maxLength: 8 }),
      endpointArb,
      async (slugs, data) => {
        const repo = createMemoryRepo();
        for (const slug of slugs) await repo.createEndpoint({ ...data, slug });

        const listed = await repo.listEndpoints();

        // Same endpoints, in reverse creation order.
        assert.deepEqual(
          listed.map((e) => e.slug),
          [...slugs].reverse(),
        );
        // createdAt is non-increasing down the list.
        for (let i = 1; i < listed.length; i++) {
          assert.ok(Date.parse(listed[i - 1].createdAt) >= Date.parse(listed[i].createdAt));
        }
      },
    ),
    { numRuns: 100 },
  );
});

// Feature: ghost-api-backend, Property 3: Log listing is newest-first, slug-filtered, and limit-bounded
// **Validates: Requirements 2.7**
test('Property 3: listLogs is newest first, slug-filtered and limit-bounded', async () => {
  const slugs = ['alpha', 'beta', 'gamma'];
  await fc.assert(
    fc.asyncProperty(
      fc.array(fc.constantFrom(...slugs), { minLength: 0, maxLength: 40 }),
      fc.option(fc.constantFrom(...slugs, 'missing'), { nil: undefined }),
      fc.option(fc.integer({ min: 0, max: 60 }), { nil: undefined }),
      async (inserted, slugFilter, limit) => {
        const repo = createMemoryRepo();
        for (let i = 0; i < inserted.length; i++) {
          await repo.insertLog({
            slug: inserted[i],
            path: `/api/mock/${inserted[i]}?i=${i}`,
            status: 200,
            latencyMs: i,
            chaos: 'none',
          });
        }

        const listed = await repo.listLogs({ slug: slugFilter, limit });

        // Expected: insertion indexes, newest first, filtered, then truncated.
        let expected = inserted.map((s, i) => ({ s, i })).filter((x) => slugFilter === undefined || x.s === slugFilter);
        expected = expected.reverse();
        if (limit !== undefined) expected = expected.slice(0, limit);

        assert.deepEqual(
          listed.map((l) => l.latencyMs),
          expected.map((x) => x.i),
        );
        if (slugFilter !== undefined) assert.ok(listed.every((l) => l.slug === slugFilter));
        if (limit !== undefined) assert.ok(listed.length <= limit);
        for (let i = 1; i < listed.length; i++) {
          assert.ok(listed[i - 1].id > listed[i].id);
          assert.ok(Date.parse(listed[i - 1].createdAt) >= Date.parse(listed[i].createdAt));
        }
      },
    ),
    { numRuns: 100 },
  );
});

// Feature: ghost-api-backend, Property 4: Clearing logs removes exactly the matching entries
// **Validates: Requirements 2.8**
test('Property 4: clearLogs removes exactly the matching entries', async () => {
  const slugs = ['alpha', 'beta', 'gamma'];
  await fc.assert(
    fc.asyncProperty(
      fc.array(fc.constantFrom(...slugs), { minLength: 0, maxLength: 40 }),
      fc.option(fc.constantFrom(...slugs, 'missing'), { nil: undefined }),
      async (inserted, slugFilter) => {
        const repo = createMemoryRepo();
        for (let i = 0; i < inserted.length; i++) {
          await repo.insertLog({
            slug: inserted[i],
            path: `/api/mock/${inserted[i]}?i=${i}`,
            status: 200,
            latencyMs: i,
            chaos: 'none',
          });
        }
        const before = await repo.listLogs({ limit: 200 });
        const matches = (l) => slugFilter === undefined || l.slug === slugFilter;
        const expectedRemoved = before.filter(matches).length;
        const expectedRemaining = before.filter((l) => !matches(l));

        const result = await repo.clearLogs({ slug: slugFilter });
        const deleted = typeof result === 'object' && result !== null ? result.deleted : result;

        assert.equal(deleted, expectedRemoved);
        assert.deepEqual(await repo.listLogs({ limit: 200 }), expectedRemaining);
      },
    ),
    { numRuns: 100 },
  );
});

// Feature: ghost-api-backend, Property 5: Log retention caps at the newest 500
// **Validates: Requirements 2.9**
test('Property 5: insertLog retains only the newest 500 entries', async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.oneof(fc.integer({ min: 0, max: 1200 }), fc.integer({ min: 495, max: 505 })),
      async (total) => {
        const repo = createMemoryRepo();
        for (let i = 0; i < total; i++) {
          await repo.insertLog({
            slug: 'alpha',
            path: `/api/mock/alpha?i=${i}`,
            status: 200,
            latencyMs: i,
            chaos: 'none',
          });
        }

        const retained = await repo.listLogs();
        const expectedCount = Math.min(total, 500);

        assert.equal(retained.length, expectedCount);
        // Newest first: indexes total-1 down to total-expectedCount.
        assert.deepEqual(
          retained.map((l) => l.latencyMs),
          Array.from({ length: expectedCount }, (_, k) => total - 1 - k),
        );
      },
    ),
    { numRuns: 30 },
  );
});

// Feature: ghost-api-backend, Property 6: Deleting an Endpoint cascades its logs only
// **Validates: Requirements 2.10**
test('Property 6: deleteEndpoint removes its logs and leaves other slugs untouched', async () => {
  const slugs = ['alpha', 'beta', 'gamma'];
  await fc.assert(
    fc.asyncProperty(
      fc.array(fc.constantFrom(...slugs), { minLength: 0, maxLength: 40 }),
      fc.constantFrom(...slugs),
      endpointArb,
      async (inserted, target, data) => {
        const repo = createMemoryRepo();
        for (const slug of slugs) await repo.createEndpoint({ ...data, slug });
        for (let i = 0; i < inserted.length; i++) {
          await repo.insertLog({
            slug: inserted[i],
            path: `/api/mock/${inserted[i]}?i=${i}`,
            status: 200,
            latencyMs: i,
            chaos: 'none',
          });
        }
        const before = await repo.listLogs({ limit: 200 });

        await repo.deleteEndpoint(target);

        const after = await repo.listLogs({ limit: 200 });
        assert.ok(!(await repo.getEndpointBySlug(target)));
        assert.ok(after.every((l) => l.slug !== target));
        assert.deepEqual(
          after,
          before.filter((l) => l.slug !== target),
        );
      },
    ),
    { numRuns: 100 },
  );
});
