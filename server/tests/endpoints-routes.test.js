import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { createApp } from '../app.js';
import { createMemoryRepo } from '../repo/memory.js';

const NUM_RUNS = 20;

let server;
let base;
let repo;
let counter = 0;

const api = (path, init) => fetch(`${base}${path}`, init);
const patchJson = (slug, body) =>
  api(`/endpoints/${slug}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

before(async () => {
  repo = createMemoryRepo();
  const app = createApp({ repo });
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  base = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

const TYPES = ['id', 'string', 'name', 'email', 'number', 'boolean', 'city', 'price', 'date'];
const fieldName = fc.stringMatching(/^[a-z][a-z0-9_]{0,9}$/);
const schemaArb = fc
  .uniqueArray(fieldName, { minLength: 1, maxLength: 6 })
  .chain((names) =>
    fc
      .array(fc.constantFrom(...TYPES), { minLength: names.length, maxLength: names.length })
      .map((types) => Object.fromEntries(names.map((n, i) => [n, types[i]]))),
  );
const nameArb = fc.stringMatching(/^[A-Za-z][A-Za-z0-9 ]{0,20}$/);
const chaosArb = fc.record(
  {
    delayMs: fc.integer({ min: 0, max: 3000 }),
    errorRate: fc.integer({ min: 0, max: 100 }),
    missingFieldRate: fc.integer({ min: 0, max: 100 }),
  },
  { requiredKeys: [] },
);
const patchArb = fc.record(
  { name: nameArb, schema: schemaArb, recordCount: fc.integer({ min: 1, max: 50 }), chaos: chaosArb },
  { requiredKeys: [] },
);

describe('endpoints route properties', () => {
  test('Property 22: Partial PATCH updates only the provided fields', async () => {
    // Feature: ghost-api-backend, Property 22: Partial PATCH updates only the provided fields
    // Validates: Requirements 6.8
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          name: nameArb,
          schema: schemaArb,
          recordCount: fc.integer({ min: 1, max: 50 }),
          chaos: chaosArb,
        }),
        patchArb,
        async (initial, patch) => {
          const slug = `patch-${++counter}`;
          const createRes = await api('/endpoints', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ slug, ...initial }),
          });
          assert.equal(createRes.status, 201);
          const { data: before } = await createRes.json();

          const res = await patchJson(slug, patch);
          assert.equal(res.status, 200);
          const { data: after } = await res.json();

          assert.equal(after.name, patch.name ?? before.name);
          assert.deepEqual(after.schema, patch.schema ?? before.schema);
          assert.deepEqual(Object.keys(after.schema), Object.keys(patch.schema ?? before.schema));
          assert.equal(after.recordCount, patch.recordCount ?? before.recordCount);
          assert.deepEqual(after.chaos, { ...before.chaos, ...(patch.chaos ?? {}) });

          assert.equal(after.slug, before.slug);
          assert.equal(after.id, before.id);
          assert.equal(after.createdAt, before.createdAt);
          assert.ok(Date.parse(after.updatedAt) > Date.parse(before.updatedAt));

          // The change is persisted, not only echoed.
          const { data: fetched } = await (await api(`/endpoints/${slug}`)).json();
          assert.deepEqual(fetched, after);
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });
});

describe('Management API unit tests', () => {
  let mServer;
  let mBase;
  let mRepo;

  const call = (path, init) => fetch(`${mBase}${path}`, init);
  const post = (body) =>
    call('/endpoints', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    });

  before(async () => {
    mRepo = createMemoryRepo();
    const app = createApp({ repo: mRepo });
    await new Promise((resolve) => {
      mServer = app.listen(0, resolve);
    });
    mBase = `http://127.0.0.1:${mServer.address().port}/api`;
  });

  after(async () => {
    await new Promise((resolve) => mServer.close(resolve));
  });

  test('create then fetch returns the same endpoint with 201', async () => {
    const res = await post({
      name: 'Users',
      slug: 'users',
      schema: { id: 'id', email: 'email' },
      recordCount: 5,
      chaos: { delayMs: 100, errorRate: 10, missingFieldRate: 20 },
    });
    assert.equal(res.status, 201);
    const { data: created } = await res.json();
    assert.equal(created.slug, 'users');
    assert.deepEqual(created.schema, { id: 'id', email: 'email' });
    assert.equal(created.recordCount, 5);
    assert.deepEqual(created.chaos, { delayMs: 100, errorRate: 10, missingFieldRate: 20 });

    const got = await call('/endpoints/users');
    assert.equal(got.status, 200);
    assert.deepEqual((await got.json()).data, created);
  });

  test('defaults are applied for recordCount and chaos', async () => {
    const res = await post({ name: 'Defaults', slug: 'defaults', schema: { id: 'id' } });
    assert.equal(res.status, 201);
    const { data } = await res.json();
    assert.equal(data.recordCount, 10);
    assert.deepEqual(data.chaos, { delayMs: 0, errorRate: 0, missingFieldRate: 0 });
  });

  test('slug is auto-generated from the name', async () => {
    const res = await post({ name: 'My Cool Things', schema: { id: 'id' } });
    assert.equal(res.status, 201);
    assert.equal((await res.json()).data.slug, 'my-cool-things');
  });

  test('mockUrl is built from the request host and slug', async () => {
    const { data } = await (await call('/endpoints/users')).json();
    assert.equal(data.mockUrl, `${mBase.replace(/\/api$/, '')}/api/mock/users`);
  });

  test('health reports ok and storage', async () => {
    const res = await call('/health');
    assert.equal(res.status, 200);
    assert.deepEqual((await res.json()).data, { ok: true, storage: 'memory' });
  });

  test('field-types lists type/example pairs including core types', async () => {
    const res = await call('/field-types');
    assert.equal(res.status, 200);
    const { data } = await res.json();
    assert.ok(Array.isArray(data) && data.length >= 26);
    for (const item of data) {
      assert.equal(typeof item.type, 'string');
      assert.ok('example' in item);
    }
    const types = data.map((d) => d.type);
    for (const t of ['id', 'uuid', 'email', 'color']) assert.ok(types.includes(t));
  });

  test('duplicate slug returns 409 CONFLICT', async () => {
    const res = await post({ name: 'Users again', slug: 'users', schema: { id: 'id' } });
    assert.equal(res.status, 409);
    assert.equal((await res.json()).error.code, 'CONFLICT');
  });

  test('invalid schema returns 400 BAD_REQUEST', async () => {
    for (const schema of [{ a: 'notatype' }, {}, 'nope', { '__proto__x': 'id', '1bad': 'id' }]) {
      const res = await post({ name: 'Bad', slug: 'bad', schema });
      assert.equal(res.status, 400);
      assert.equal((await res.json()).error.code, 'BAD_REQUEST');
    }
  });

  test('malformed JSON returns 400 INVALID_JSON', async () => {
    const res = await post('{ not json');
    assert.equal(res.status, 400);
    assert.equal((await res.json()).error.code, 'INVALID_JSON');
  });

  test('unknown slug returns 404 NOT_FOUND on get, patch, delete and preview', async () => {
    const requests = [
      call('/endpoints/ghost-nope'),
      call('/endpoints/ghost-nope', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: 'x' }),
      }),
      call('/endpoints/ghost-nope', { method: 'DELETE' }),
      call('/endpoints/ghost-nope/preview'),
    ];
    for (const res of await Promise.all(requests)) {
      assert.equal(res.status, 404);
      assert.equal((await res.json()).error.code, 'NOT_FOUND');
    }
  });

  test('delete returns 204 with no body, then the endpoint is gone', async () => {
    await post({ name: 'Temp', slug: 'temp', schema: { id: 'id' } });
    const res = await call('/endpoints/temp', { method: 'DELETE' });
    assert.equal(res.status, 204);
    assert.equal(await res.text(), '');
    assert.equal((await call('/endpoints/temp')).status, 404);
  });

  test('preview returns stable records and does not create logs', async () => {
    const before = await mRepo.listLogs({});
    const a = await call('/endpoints/users/preview');
    const b = await call('/endpoints/users/preview');
    assert.equal(a.status, 200);
    const dataA = (await a.json()).data;
    assert.equal(dataA.length, 5);
    assert.deepEqual(dataA, (await b.json()).data);
    const after = await mRepo.listLogs({});
    assert.equal(after.length, before.length);
  });

  test('201st endpoint is rejected with 429 GRAVEYARD_FULL', async () => {
    const fullRepo = createMemoryRepo();
    for (let i = 0; i < 200; i++) {
      await fullRepo.createEndpoint({
        slug: `fill-${i}`,
        name: `Fill ${i}`,
        schema: { id: 'id' },
        recordCount: 1,
        chaos: { delayMs: 0, errorRate: 0, missingFieldRate: 0 },
      });
    }
    const app = createApp({ repo: fullRepo });
    const s = await new Promise((resolve) => {
      const inst = app.listen(0, () => resolve(inst));
    });
    try {
      const res = await fetch(`http://127.0.0.1:${s.address().port}/api/endpoints`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: 'One too many', slug: 'one-too-many', schema: { id: 'id' } }),
      });
      assert.equal(res.status, 429);
      assert.equal((await res.json()).error.code, 'GRAVEYARD_FULL');
    } finally {
      await new Promise((resolve) => s.close(resolve));
    }
  });
});
