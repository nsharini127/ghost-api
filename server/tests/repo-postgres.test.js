import { describe, it, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import { createPostgresRepo, DuplicateSlugError } from '../repo/postgres.js';
import { LIMITS } from '../config.js';

// Runs only against a real database. Without TEST_DATABASE_URL the suite is skipped
// and no pool is created (pools are built inside `before`, which never runs when skipped).
const URL_ = process.env.TEST_DATABASE_URL;

describe('Postgres repo contract', { skip: !URL_ }, () => {
  let repo;
  let pool;

  const make = (slug, extra = {}) => ({
    slug,
    name: `Name ${slug}`,
    schema: { id: 'id', name: 'name' },
    recordCount: 5,
    ...extra,
  });

  before(async () => {
    repo = createPostgresRepo({ connectionString: URL_ });
    await repo.init();
    pool = new pg.Pool({
      connectionString: URL_,
      ...(/@(localhost|127\.0\.0\.1)/i.test(URL_) || /sslmode=disable/i.test(URL_)
        ? {}
        : { ssl: { rejectUnauthorized: false } }),
    });
  });

  beforeEach(async () => {
    await pool.query('TRUNCATE request_logs, endpoints RESTART IDENTITY CASCADE');
  });

  after(async () => {
    if (repo) await repo.close();
    if (pool) await pool.end();
  });

  it('creates and fetches an endpoint with defaults', async () => {
    const created = await repo.createEndpoint(make('users'));
    assert.equal(created.slug, 'users');
    assert.equal(created.recordCount, 5);
    assert.deepEqual(created.chaos, { delayMs: 0, errorRate: 0, missingFieldRate: 0 });
    assert.deepEqual(await repo.getEndpointBySlug('users'), created);
    assert.equal(await repo.countEndpoints(), 1);
  });

  it('rejects a duplicate slug with DuplicateSlugError', async () => {
    await repo.createEndpoint(make('dup'));
    await assert.rejects(() => repo.createEndpoint(make('dup')), DuplicateSlugError);
  });

  it('lists endpoints newest first', async () => {
    await repo.createEndpoint(make('a'));
    await repo.createEndpoint(make('b'));
    await repo.createEndpoint(make('c'));
    const slugs = (await repo.listEndpoints()).map((e) => e.slug);
    assert.deepEqual(slugs, ['c', 'b', 'a']);
  });

  it('returns undefined for a missing slug', async () => {
    assert.equal(await repo.getEndpointBySlug('nope'), undefined);
    assert.equal(await repo.updateEndpoint('nope', { name: 'x' }), undefined);
    assert.equal(await repo.deleteEndpoint('nope'), false);
  });

  it('preserves schema key order', async () => {
    const schema = { zeta: 'string', alpha: 'email', mid: 'id', _b: 'number', a1: 'uuid' };
    await repo.createEndpoint(make('order', { schema }));
    const got = await repo.getEndpointBySlug('order');
    assert.deepEqual(Object.keys(got.schema), Object.keys(schema));
  });

  it('updates only provided values and merges chaos', async () => {
    const before_ = await repo.createEndpoint(make('upd', { chaos: { delayMs: 100, errorRate: 10, missingFieldRate: 5 } }));
    const updated = await repo.updateEndpoint('upd', { name: 'Renamed', chaos: { errorRate: 50 } });
    assert.equal(updated.name, 'Renamed');
    assert.equal(updated.recordCount, 5);
    assert.deepEqual(updated.schema, before_.schema);
    assert.deepEqual(updated.chaos, { delayMs: 100, errorRate: 50, missingFieldRate: 5 });
    assert.ok(updated.updatedAt >= before_.updatedAt);
  });

  it('delete cascades logs for that endpoint only', async () => {
    await repo.createEndpoint(make('x'));
    await repo.createEndpoint(make('y'));
    await repo.insertLog({ slug: 'x', path: '/api/mock/x', status: 200, latencyMs: 1, chaos: 'none' });
    await repo.insertLog({ slug: 'y', path: '/api/mock/y', status: 200, latencyMs: 1, chaos: 'none' });
    assert.equal(await repo.deleteEndpoint('x'), true);
    assert.equal(await repo.getEndpointBySlug('x'), undefined);
    assert.equal((await repo.listLogs({ slug: 'x' })).length, 0);
    assert.equal((await repo.listLogs({ slug: 'y' })).length, 1);
  });

  it('retains only the newest 500 logs', async () => {
    await repo.createEndpoint(make('ret'));
    const max = LIMITS.MAX_RETAINED_LOGS;
    // Bulk-seed `max` rows in one query. They get lower ids (the trim orders on id)
    // and older created_at values than the 3 rows inserted through the repo below.
    await pool.query(
      `INSERT INTO request_logs (endpoint_id, slug, path, status, latency_ms, chaos, created_at)
       SELECT (SELECT id FROM endpoints WHERE slug = 'ret'), 'ret', '/seed?i=' || g, 200, 1, 'none',
              now() - interval '1 hour' + g * interval '1 millisecond'
       FROM generate_series(0, $1::int - 1) AS g
       ORDER BY g`,
      [max],
    );
    const { rows: [{ maxSeedId }] } = await pool.query(
      'SELECT max(id)::int AS "maxSeedId" FROM request_logs',
    );

    for (let i = 0; i < 3; i++) {
      await repo.insertLog({ slug: 'ret', path: `/new?i=${i}`, status: 200, latencyMs: i, chaos: 'none' });
    }

    const logs = await repo.listLogs({ limit: 1000 });
    const paths = new Set(logs.map((l) => l.path));
    assert.equal(logs.length, max);
    for (let i = 0; i < 3; i++) {
      assert.ok(!paths.has(`/seed?i=${i}`), `oldest seeded row ${i} should be trimmed`);
      assert.ok(paths.has(`/new?i=${i}`), `new row ${i} should be kept`);
    }
    assert.ok(paths.has('/seed?i=3'), 'fourth-oldest seeded row should be kept');

    // The new rows are strictly newer than every seeded row, by id and by timestamp.
    const newRows = logs.filter((l) => l.path.startsWith('/new'));
    const seedRows = logs.filter((l) => l.path.startsWith('/seed'));
    assert.ok(newRows.every((n) => n.id > maxSeedId));
    const newestSeed = Math.max(...seedRows.map((s) => Date.parse(s.createdAt)));
    assert.ok(newRows.every((n) => Date.parse(n.createdAt) > newestSeed));
    assert.deepEqual(logs.slice(0, 3).map((l) => l.path), ['/new?i=2', '/new?i=1', '/new?i=0']);
  });

  it('lists logs newest first with slug filter and limit', async () => {
    await repo.createEndpoint(make('p'));
    await repo.createEndpoint(make('q'));
    await repo.insertLog({ slug: 'p', path: '/1', status: 200, latencyMs: 1, chaos: 'none' });
    await repo.insertLog({ slug: 'q', path: '/2', status: 500, latencyMs: 2, chaos: 'error=500' });
    await repo.insertLog({ slug: 'p', path: '/3', status: 200, latencyMs: 3, chaos: 'delay=10ms' });

    const all = await repo.listLogs({});
    assert.deepEqual(all.map((l) => l.path), ['/3', '/2', '/1']);
    assert.deepEqual(Object.keys(all[0]).sort(), ['chaos', 'createdAt', 'id', 'latencyMs', 'path', 'slug', 'status']);

    assert.deepEqual((await repo.listLogs({ slug: 'p' })).map((l) => l.path), ['/3', '/1']);
    assert.deepEqual((await repo.listLogs({ limit: 2 })).map((l) => l.path), ['/3', '/2']);
  });

  it('clearLogs returns the deleted count', async () => {
    await repo.createEndpoint(make('m'));
    await repo.createEndpoint(make('n'));
    await repo.insertLog({ slug: 'm', path: '/1', status: 200, latencyMs: 1, chaos: 'none' });
    await repo.insertLog({ slug: 'm', path: '/2', status: 200, latencyMs: 1, chaos: 'none' });
    await repo.insertLog({ slug: 'n', path: '/3', status: 200, latencyMs: 1, chaos: 'none' });
    assert.equal(await repo.clearLogs({ slug: 'm' }), 2);
    assert.equal((await repo.listLogs({})).length, 1);
    assert.equal(await repo.clearLogs({}), 1);
    assert.equal(await repo.clearLogs({}), 0);
  });

  it('enforces CHECK constraints on direct inserts', async () => {
    const insert = (rc, d, e, m) =>
      pool.query(
        `INSERT INTO endpoints (slug, name, schema, record_count, delay_ms, error_rate, missing_field_rate)
         VALUES ($1, 'n', '{"id":"id"}'::json, $2, $3, $4, $5)`,
        [`chk-${Math.random().toString(36).slice(2)}`, rc, d, e, m],
      );
    await assert.rejects(() => insert(0, 0, 0, 0), { code: '23514' });
    await assert.rejects(() => insert(51, 0, 0, 0), { code: '23514' });
    await assert.rejects(() => insert(5, 3001, 0, 0), { code: '23514' });
    await assert.rejects(() => insert(5, 0, 101, 0), { code: '23514' });
    await assert.rejects(() => insert(5, 0, 0, -1), { code: '23514' });
    await insert(50, 3000, 100, 100);
  });
});
