import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { createApp } from '../app.js';
import { createMemoryRepo } from '../repo/memory.js';

const TIMER_SLACK_MS = 5;

let server;
let base;
let repo;
let counter = 0;

const get = (path) => fetch(`${base}${path}`);

// Create a throwaway endpoint with the given chaos settings.
async function makeEndpoint(chaos) {
  counter += 1;
  const slug = `chaos-http-${counter}`;
  await repo.createEndpoint({
    slug,
    name: slug,
    schema: { id: 'id', name: 'name' },
    recordCount: 3,
    chaos,
  });
  return slug;
}

before(async () => {
  repo = createMemoryRepo();
  const app = createApp({ repo });
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  base = `http://127.0.0.1:${server.address().port}/api/mock`;
});

after(async () => {
  await new Promise((resolve) => {
    server.close(resolve);
    server.closeAllConnections?.();
  });
});

describe('chaos over HTTP', () => {
  test('Property 28: Configured delay is always honored', async () => {
    // Feature: ghost-api-backend, Property 28: Configured delay is always honored
    // Validates: Requirements 9.2
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 50, max: 100 }), async (delayMs) => {
        const slug = await makeEndpoint({ delayMs, errorRate: 0, missingFieldRate: 0 });
        const start = performance.now();
        const res = await get(`/${slug}`);
        await res.json();
        const elapsed = performance.now() - start;
        assert.equal(res.status, 200);
        assert.ok(
          elapsed >= delayMs - TIMER_SLACK_MS,
          `elapsed ${elapsed.toFixed(1)}ms < delay ${delayMs}ms`,
        );
      }),
      { numRuns: 20 },
    );
  });

  test('errorRate 100 always returns a simulated error with matching header', async () => {
    const slug = await makeEndpoint({ delayMs: 0, errorRate: 100, missingFieldRate: 0 });
    for (let i = 0; i < 8; i += 1) {
      const res = await get(`/${slug}`);
      const body = await res.json();
      assert.ok([500, 502, 503, 429].includes(res.status), `status ${res.status}`);
      assert.equal(body.error.simulated, true);
      assert.ok(body.error.code);
      assert.ok(body.error.message);
      assert.equal(res.headers.get('x-ghost-chaos'), `error=${res.status}`);
    }
  });

  test('missingFieldRate 100 keeps only id-typed fields and tags the count', async () => {
    const slug = await makeEndpoint({ delayMs: 0, errorRate: 0, missingFieldRate: 100 });
    const res = await get(`/${slug}`);
    const records = await res.json();
    assert.equal(res.status, 200);
    assert.equal(records.length, 3);
    for (const record of records) assert.deepEqual(Object.keys(record), ['id']);
    assert.equal(res.headers.get('x-ghost-chaos'), 'missing=3');

    const single = await (await get(`/${slug}/1`)).json();
    assert.deepEqual(Object.keys(single), ['id']);
  });

  test('configured delay is applied and tagged', async () => {
    const slug = await makeEndpoint({ delayMs: 120, errorRate: 0, missingFieldRate: 0 });
    const start = performance.now();
    const res = await get(`/${slug}`);
    await res.json();
    const elapsed = performance.now() - start;
    assert.ok(elapsed >= 120 - TIMER_SLACK_MS, `elapsed ${elapsed.toFixed(1)}ms`);
    assert.equal(res.headers.get('x-ghost-chaos'), 'delay=120ms');
    assert.ok(Number(res.headers.get('x-ghost-latency')) >= 120 - TIMER_SLACK_MS);
  });

  test('delay and missing tags combine in order', async () => {
    const slug = await makeEndpoint({ delayMs: 60, errorRate: 0, missingFieldRate: 100 });
    const res = await get(`/${slug}`);
    await res.json();
    assert.equal(res.headers.get('x-ghost-chaos'), 'delay=60ms, missing=3');
  });

  test('no chaos reports none', async () => {
    const slug = await makeEndpoint({ delayMs: 0, errorRate: 0, missingFieldRate: 0 });
    const res = await get(`/${slug}`);
    await res.json();
    assert.equal(res.headers.get('x-ghost-chaos'), 'none');
  });

  test('preview ignores chaos: full fields, 200, no delay or error', async () => {
    const slug = await makeEndpoint({ delayMs: 500, errorRate: 100, missingFieldRate: 100 });
    const start = performance.now();
    const res = await fetch(`${base.replace(/\/mock$/, '')}/endpoints/${slug}/preview`);
    const body = await res.json();
    const elapsed = performance.now() - start;
    assert.equal(res.status, 200);
    assert.ok(elapsed < 400, `preview took ${elapsed.toFixed(1)}ms`);
    const records = body.data;
    assert.equal(records.length, 3);
    for (const record of records) assert.deepEqual(Object.keys(record), ['id', 'name']);
  });
});
