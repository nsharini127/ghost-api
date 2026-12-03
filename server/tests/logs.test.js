import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { createApp } from '../app.js';
import { createMemoryRepo } from '../repo/memory.js';

let server;
let base;
let repo;
let counter = 0;

async function makeEndpoint(chaos, recordCount) {
  counter += 1;
  const slug = `logs-${counter}`;
  await repo.createEndpoint({
    slug,
    name: slug,
    schema: { id: 'id', name: 'name', email: 'email' },
    recordCount,
    chaos,
  });
  return slug;
}

// Logging happens after the response finishes, so poll until the entry shows up.
async function waitForLogs(slug, expected) {
  for (let i = 0; i < 100; i += 1) {
    const logs = await repo.listLogs({ slug });
    if (logs.length >= expected) return logs;
    await new Promise((r) => setTimeout(r, 5));
  }
  return repo.listLogs({ slug });
}

before(async () => {
  repo = createMemoryRepo();
  const app = createApp({ repo });
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => {
    server.close(resolve);
    server.closeAllConnections?.();
  });
});

describe('request logging', () => {
  test('Property 32: Logged entries reflect the actual request and outcome', async () => {
    // Feature: ghost-api-backend, Property 32: Logged entries reflect the actual request and outcome
    // Validates: Requirements 10.1
    const chaosArb = fc.record({
      delayMs: fc.integer({ min: 0, max: 60 }),
      errorRate: fc.constantFrom(0, 100),
      missingFieldRate: fc.integer({ min: 0, max: 100 }),
    });
    const requestArb = fc.oneof(
      fc.record({
        kind: fc.constant('collection'),
        count: fc.option(fc.integer({ min: 1, max: 60 }), { nil: undefined }),
      }),
      fc.record({ kind: fc.constant('single'), id: fc.integer({ min: 1, max: 5 }) }),
    );

    await fc.assert(
      fc.asyncProperty(chaosArb, requestArb, async (chaos, request) => {
        const slug = await makeEndpoint(chaos, 5);
        let path = `/api/mock/${slug}`;
        if (request.kind === 'single') path += `/${request.id}`;
        else if (request.count !== undefined) path += `?count=${request.count}`;

        const res = await fetch(`${base}${path}`);
        await res.arrayBuffer();

        const logs = await waitForLogs(slug, 1);
        assert.equal(logs.length, 1);
        const [entry] = logs;
        assert.equal(entry.slug, slug);
        assert.equal(entry.path, path);
        assert.equal(entry.status, res.status);
        assert.ok(Number.isFinite(entry.latencyMs) && entry.latencyMs >= 0);
        assert.equal(entry.chaos, res.headers.get('X-Ghost-Chaos'));
      }),
      { numRuns: 25 },
    );
  });
});

// ---- Unit tests for logging (Requirements 13.10, 10.2, 10.3) ----

async function startApp(appRepo) {
  const app = createApp({ repo: appRepo });
  const srv = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  return {
    url: `http://127.0.0.1:${srv.address().port}`,
    close: () =>
      new Promise((resolve) => {
        srv.close(resolve);
        srv.closeAllConnections?.();
      }),
  };
}

async function seedEndpoint(r, slug) {
  await r.createEndpoint({
    slug,
    name: slug,
    schema: { id: 'id', name: 'name' },
    recordCount: 3,
    chaos: { delayMs: 0, errorRate: 0, missingFieldRate: 0 },
  });
}

describe('logging unit tests', () => {
  test('logs are recorded and listed newest first via GET /api/logs', async () => {
    const r = createMemoryRepo();
    await seedEndpoint(r, 'order');
    const s = await startApp(r);
    try {
      for (const path of ['/api/mock/order?count=1', '/api/mock/order?count=2', '/api/mock/order/1']) {
        const res = await fetch(`${s.url}${path}`);
        await res.arrayBuffer();
        await waitForLogsIn(r, 'order', [path].length + (await r.listLogs({ slug: 'order' })).length);
      }
      const res = await fetch(`${s.url}/api/logs?slug=order`);
      assert.equal(res.status, 200);
      const { data } = await res.json();
      assert.deepEqual(
        data.map((l) => l.path),
        ['/api/mock/order/1', '/api/mock/order?count=2', '/api/mock/order?count=1'],
      );
    } finally {
      await s.close();
    }
  });

  test('limit is capped at 200 and invalid limit returns 400', async () => {
    const r = createMemoryRepo();
    await seedEndpoint(r, 'cap');
    for (let i = 0; i < 250; i += 1) {
      await r.insertLog({ slug: 'cap', path: `/api/mock/cap?i=${i}`, status: 200, latencyMs: 1, chaos: 'none' });
    }
    const s = await startApp(r);
    try {
      const big = await (await fetch(`${s.url}/api/logs?limit=1000`)).json();
      assert.equal(big.data.length, 200);
      const def = await (await fetch(`${s.url}/api/logs`)).json();
      assert.equal(def.data.length, 50);
      for (const bad of ['abc', '0', '-5', '1.5']) {
        const res = await fetch(`${s.url}/api/logs?limit=${bad}`);
        assert.equal(res.status, 400, `limit=${bad}`);
        assert.equal((await res.json()).error.code, 'BAD_REQUEST');
      }
    } finally {
      await s.close();
    }
  });

  test('DELETE /api/logs clears by slug, then all, returning { data: { deleted } }', async () => {
    const r = createMemoryRepo();
    await seedEndpoint(r, 'one');
    await seedEndpoint(r, 'two');
    for (const slug of ['one', 'one', 'two']) {
      await r.insertLog({ slug, path: `/api/mock/${slug}`, status: 200, latencyMs: 1, chaos: 'none' });
    }
    const s = await startApp(r);
    try {
      const bySlug = await fetch(`${s.url}/api/logs?slug=one`, { method: 'DELETE' });
      assert.equal(bySlug.status, 200);
      assert.deepEqual(await bySlug.json(), { data: { deleted: 2 } });
      assert.equal((await r.listLogs({ slug: 'two' })).length, 1);
      assert.equal((await r.listLogs({ slug: 'one' })).length, 0);

      const all = await fetch(`${s.url}/api/logs`, { method: 'DELETE' });
      assert.deepEqual(await all.json(), { data: { deleted: 1 } });
      assert.equal((await r.listLogs({})).length, 0);
    } finally {
      await s.close();
    }
  });

  test('mock response completes when insertLog is slow', async () => {
    const r = createMemoryRepo();
    await seedEndpoint(r, 'slow');
    let inserted = 0;
    const slowRepo = {
      ...r,
      insertLog: async (entry) => {
        await new Promise((resolve) => setTimeout(resolve, 300));
        inserted += 1;
        return r.insertLog(entry);
      },
    };
    const s = await startApp(slowRepo);
    try {
      const t0 = Date.now();
      const res = await fetch(`${s.url}/api/mock/slow`);
      const body = await res.json();
      const elapsed = Date.now() - t0;
      assert.equal(res.status, 200);
      assert.equal(body.length, 3);
      assert.ok(elapsed < 250, `response took ${elapsed}ms, should not wait for insertLog`);
      await waitForLogsIn(r, 'slow', 1);
      assert.equal(inserted, 1);
    } finally {
      await s.close();
    }
  });

  test('mock response completes when insertLog rejects', async () => {
    const r = createMemoryRepo();
    await seedEndpoint(r, 'broken');
    const failingRepo = {
      ...r,
      insertLog: async () => {
        throw new Error('db down');
      },
    };
    const s = await startApp(failingRepo);
    const original = console.error;
    const errors = [];
    console.error = (...args) => errors.push(args);
    try {
      const res = await fetch(`${s.url}/api/mock/broken`);
      assert.equal(res.status, 200);
      assert.equal((await res.json()).length, 3);
      for (let i = 0; i < 100 && errors.length === 0; i += 1) {
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
      assert.equal(errors.length, 1);
      // Server is still healthy afterwards.
      const again = await fetch(`${s.url}/api/mock/broken/1`);
      assert.equal(again.status, 200);
      await again.arrayBuffer();
    } finally {
      console.error = original;
      await s.close();
    }
  });
});

async function waitForLogsIn(r, slug, expected) {
  for (let i = 0; i < 100; i += 1) {
    const logs = await r.listLogs({ slug });
    if (logs.length >= expected) return logs;
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  return r.listLogs({ slug });
}
