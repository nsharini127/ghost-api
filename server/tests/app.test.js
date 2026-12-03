import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../app.js';
import { createMemoryRepo } from '../repo/memory.js';
import { seedDemoData } from '../repo/seed.js';

function listen(app) {
  return new Promise((resolve) => {
    const server = app.listen(0, () => resolve({ server, base: `http://127.0.0.1:${server.address().port}` }));
  });
}
const close = (server) => new Promise((r) => server.close(r));

describe('rate limiting', () => {
  test('returns 429 RATE_LIMITED after exceeding the limit', async () => {
    const { server, base } = await listen(
      createApp({ repo: createMemoryRepo(), rateLimit: { max: 3, windowMs: 60_000 } }),
    );
    try {
      for (let i = 0; i < 3; i += 1) {
        const ok = await fetch(`${base}/api/health`);
        assert.equal(ok.status, 200);
      }
      const res = await fetch(`${base}/api/health`);
      assert.equal(res.status, 429);
      const body = await res.json();
      assert.equal(body.error.code, 'RATE_LIMITED');
      assert.equal(typeof body.error.message, 'string');
    } finally {
      await close(server);
    }
  });
});

describe('unmatched api and static serving', () => {
  const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'ghost-dist-'));
  fs.writeFileSync(path.join(dist, 'index.html'), '<html><body>GHOST-INDEX</body></html>');
  fs.writeFileSync(path.join(dist, 'hello.txt'), 'static-hello');
  after(() => fs.rmSync(dist, { recursive: true, force: true }));

  test('unmatched /api path returns 404 NOT_FOUND', async () => {
    const { server, base } = await listen(createApp({ repo: createMemoryRepo(), clientDist: dist }));
    try {
      const res = await fetch(`${base}/api/nope/at/all`);
      assert.equal(res.status, 404);
      const body = await res.json();
      assert.equal(body.error.code, 'NOT_FOUND');
      assert.equal(typeof body.error.message, 'string');
    } finally {
      await close(server);
    }
  });

  test('serves index.html for unknown non-api paths and static files', async () => {
    const { server, base } = await listen(createApp({ repo: createMemoryRepo(), clientDist: dist }));
    try {
      const spa = await fetch(`${base}/some/client/route`);
      assert.equal(spa.status, 200);
      assert.match(await spa.text(), /GHOST-INDEX/);

      const file = await fetch(`${base}/hello.txt`);
      assert.equal(file.status, 200);
      assert.equal(await file.text(), 'static-hello');
    } finally {
      await close(server);
    }
  });

  test('does not apply SPA fallback to /api paths', async () => {
    const { server, base } = await listen(createApp({ repo: createMemoryRepo(), clientDist: dist }));
    try {
      const res = await fetch(`${base}/api/unknown`);
      assert.equal(res.status, 404);
      assert.match(res.headers.get('content-type'), /json/);
      const text = await res.text();
      assert.ok(!text.includes('GHOST-INDEX'));
    } finally {
      await close(server);
    }
  });
});

describe('seedDemoData', () => {
  const original = process.env.SEED_DEMO;
  after(() => {
    if (original === undefined) delete process.env.SEED_DEMO;
    else process.env.SEED_DEMO = original;
  });

  test('creates three demo endpoints with the stated chaos on an empty repo', async () => {
    delete process.env.SEED_DEMO;
    const repo = createMemoryRepo();
    await seedDemoData(repo);
    const list = await repo.listEndpoints();
    assert.equal(list.length, 3);
    const bySlug = Object.fromEntries(list.map((e) => [e.slug, e]));
    assert.deepEqual(Object.keys(bySlug).sort(), ['haunted-posts', 'products', 'users']);
    assert.deepEqual(bySlug['haunted-posts'].chaos, { delayMs: 1200, errorRate: 25, missingFieldRate: 20 });
    assert.deepEqual(bySlug.users.chaos, { delayMs: 0, errorRate: 0, missingFieldRate: 0 });
    assert.deepEqual(bySlug.products.chaos, { delayMs: 0, errorRate: 0, missingFieldRate: 0 });
  });

  test('leaves existing endpoints unchanged when repo is non-empty', async () => {
    delete process.env.SEED_DEMO;
    const repo = createMemoryRepo();
    await repo.createEndpoint({
      slug: 'mine',
      name: 'Mine',
      schema: { id: 'id' },
      recordCount: 2,
      chaos: { delayMs: 0, errorRate: 0, missingFieldRate: 0 },
    });
    await seedDemoData(repo);
    const list = await repo.listEndpoints();
    assert.equal(list.length, 1);
    assert.equal(list[0].slug, 'mine');
  });

  test('skips seeding when SEED_DEMO=false', async () => {
    process.env.SEED_DEMO = 'false';
    const repo = createMemoryRepo();
    await seedDemoData(repo);
    assert.equal((await repo.listEndpoints()).length, 0);
  });
});
