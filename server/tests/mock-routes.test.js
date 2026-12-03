import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { createApp } from '../app.js';
import { createMemoryRepo } from '../repo/memory.js';

const NUM_RUNS = 20;
const CHAOS_TAG_RE = /^(none|(delay=\d+ms|error=\d+|missing=\d+)(, (delay=\d+ms|error=\d+|missing=\d+))*)$/;

const SEEDS = [
  { slug: 'users', name: 'Users', schema: { id: 'id', name: 'name', email: 'email' }, recordCount: 10 },
  { slug: 'products', name: 'Products', schema: { id: 'id', title: 'product', price: 'price' }, recordCount: 3 },
  { slug: 'big-list', name: 'Big List', schema: { id: 'id', city: 'city', active: 'boolean' }, recordCount: 50 },
];

let server;
let base;

const get = (path) => fetch(`${base}${path}`);

before(async () => {
  const repo = createMemoryRepo();
  for (const seed of SEEDS) await repo.createEndpoint(seed);
  const app = createApp({ repo });
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  base = `http://127.0.0.1:${server.address().port}/api/mock`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

const seedArb = fc.constantFrom(...SEEDS);

describe('mock route properties', () => {
  test('Property 23: Returned record count follows the count parameter', async () => {
    // Feature: ghost-api-backend, Property 23: Returned record count follows the `count` parameter
    // Validates: Requirements 8.2, 8.3, 8.4
    await fc.assert(
      fc.asyncProperty(
        seedArb,
        fc.oneof(
          fc.constant({ kind: 'omitted' }),
          fc.integer({ min: 1, max: 120 }).map((n) => ({ kind: 'valid', n })),
          fc
            .constantFrom('0', '-1', '-20', '1.5', 'abc', '', '1e2', ' 3', '3x')
            .map((raw) => ({ kind: 'invalid', raw })),
        ),
        async (seed, c) => {
          if (c.kind === 'omitted') {
            const res = await get(`/${seed.slug}`);
            assert.equal(res.status, 200);
            assert.equal((await res.json()).length, seed.recordCount);
          } else if (c.kind === 'valid') {
            const res = await get(`/${seed.slug}?count=${c.n}`);
            assert.equal(res.status, 200);
            assert.equal((await res.json()).length, Math.min(c.n, 50));
          } else {
            const res = await get(`/${seed.slug}?count=${encodeURIComponent(c.raw)}`);
            assert.equal(res.status, 400);
            assert.ok((await res.json()).error);
          }
        },
      ),
      { numRuns: 25 },
    );
  });

  test('Property 24: Single-record lookup matches the collection', async () => {
    // Feature: ghost-api-backend, Property 24: Single-record lookup matches the collection
    // Validates: Requirements 8.6
    await fc.assert(
      fc.asyncProperty(seedArb, fc.nat(), async (seed, n) => {
        const id = (n % seed.recordCount) + 1;
        const collection = await (await get(`/${seed.slug}`)).json();
        const res = await get(`/${seed.slug}/${id}`);
        assert.equal(res.status, 200);
        assert.deepEqual(await res.json(), collection[id - 1]);
      }),
      { numRuns: NUM_RUNS },
    );
  });

  test('Property 25: Out-of-range or non-integer ids are rejected', async () => {
    // Feature: ghost-api-backend, Property 25: Out-of-range or non-integer ids are rejected
    // Validates: Requirements 8.7
    const badId = (seed) =>
      fc.oneof(
        fc.integer({ min: seed.recordCount + 1, max: seed.recordCount + 1000 }).map(String),
        fc.integer({ min: -1000, max: 0 }).map(String),
        fc.constantFrom('abc', '1.5', '1e1', '0x1', 'null', 'NaN', '-0', '%20', '1%202'),
        fc.stringMatching(/^[a-z]{1,10}$/),
      );
    await fc.assert(
      fc.asyncProperty(
        seedArb.chain((seed) => fc.tuple(fc.constant(seed), badId(seed))),
        async ([seed, id]) => {
          const res = await get(`/${seed.slug}/${id}`);
          assert.equal(res.status, 404);
          assert.ok((await res.json()).error);
        },
      ),
      { numRuns: 25 },
    );
  });

  test('Property 26: Unknown slugs are always 404', async () => {
    // Feature: ghost-api-backend, Property 26: Unknown slugs are always 404
    // Validates: Requirements 8.8
    await fc.assert(
      fc.asyncProperty(
        fc.stringMatching(/^[a-z0-9]{1,20}$/).map((s) => `nope-${s}`),
        fc.option(fc.integer({ min: 1, max: 50 }), { nil: undefined }),
        async (slug, id) => {
          for (const path of [`/${slug}`, `/${slug}/${id ?? 1}`]) {
            const res = await get(path);
            assert.equal(res.status, 404);
            assert.match(res.headers.get('content-type'), /application\/json/);
            assert.ok((await res.json()).error);
          }
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });

  test('Property 27: Mock responses always carry required headers', async () => {
    // Feature: ghost-api-backend, Property 27: Mock responses always carry required headers
    // Validates: Requirements 8.9, 8.10
    await fc.assert(
      fc.asyncProperty(seedArb, fc.boolean(), fc.boolean(), async (seed, single, fresh) => {
        const path = single ? `/${seed.slug}/1` : `/${seed.slug}${fresh ? '?fresh=true' : ''}`;
        const res = await get(path);
        assert.equal(res.status, 200);
        assert.equal(res.headers.get('access-control-allow-origin'), '*');
        assert.match(res.headers.get('x-ghost-chaos'), CHAOS_TAG_RE);
        assert.match(res.headers.get('x-ghost-latency'), /^\d+$/);
        const exposed = (res.headers.get('access-control-expose-headers') ?? '').toLowerCase();
        assert.ok(exposed.includes('x-ghost-chaos'));
        assert.ok(exposed.includes('x-ghost-latency'));
      }),
      { numRuns: NUM_RUNS },
    );
  });
});

describe('mock route unit tests', () => {
  test('sets Access-Control-Allow-Origin: *', async () => {
    const res = await get('/users');
    assert.equal(res.headers.get('access-control-allow-origin'), '*');
  });

  test('caps count at 50', async () => {
    const res = await get('/big-list?count=50');
    assert.equal((await res.json()).length, 50);
    const capped = await get('/users?count=9999');
    assert.equal(capped.status, 200);
    assert.equal((await capped.json()).length, 50);
  });

  test('returns 400 for invalid count', async () => {
    for (const raw of ['0', '-5', 'abc', '2.5']) {
      const res = await get(`/users?count=${raw}`);
      assert.equal(res.status, 400);
      assert.equal((await res.json()).error.code, 'BAD_REQUEST');
    }
  });

  test('fresh=true differs from stable output, stable output repeats', async () => {
    const stable1 = await (await get('/users')).json();
    const stable2 = await (await get('/users')).json();
    const fresh = await (await get('/users?fresh=true')).json();
    assert.deepEqual(stable1, stable2);
    assert.notDeepEqual(fresh, stable1);
  });

  test('single record equals the collection record', async () => {
    const collection = await (await get('/users')).json();
    const res = await get('/users/4');
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), collection[3]);
  });
});
