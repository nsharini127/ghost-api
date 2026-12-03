// Scripted smoke check. Usage: SMOKE_URL=http://localhost:3999 node scripts/smoke.mjs
const BASE = (process.env.SMOKE_URL || 'http://localhost:3001').replace(/\/+$/, '');
const slug = `smoke-${Date.now()}`;
let failed = 0;

async function check(name, fn) {
  try {
    const detail = await fn();
    console.log(`PASS ${name}${detail ? ` (${detail})` : ''}`);
  } catch (err) {
    failed += 1;
    console.log(`FAIL ${name}: ${err.message}`);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function json(path, init) {
  const res = await fetch(BASE + path, init);
  const text = await res.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    /* leave null */
  }
  return { res, body, text };
}

const jsonInit = (method, payload) => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(payload),
});

await check('GET /api/health', async () => {
  const { res, body } = await json('/api/health');
  assert(res.status === 200, `status ${res.status}`);
  assert(body?.data?.ok === true, 'data.ok is not true');
  return `storage=${body.data.storage}`;
});

await check('GET /api/field-types', async () => {
  const { res, body } = await json('/api/field-types');
  assert(res.status === 200, `status ${res.status}`);
  assert(Array.isArray(body?.data) && body.data.length > 0, 'empty list');
  return `${body.data.length} types`;
});

const payload = {
  name: 'Smoke',
  slug,
  schema: { id: 'id', name: 'name', email: 'email' },
  recordCount: 5,
};

await check('POST /api/endpoints', async () => {
  const { res, body } = await json('/api/endpoints', jsonInit('POST', payload));
  assert(res.status === 201, `status ${res.status}`);
  assert(body?.data?.slug === slug, 'slug mismatch');
  return slug;
});

await check('POST duplicate slug -> 409 CONFLICT', async () => {
  const { res, body } = await json('/api/endpoints', jsonInit('POST', payload));
  assert(res.status === 409, `status ${res.status}`);
  assert(body?.error?.code === 'CONFLICT', `code ${body?.error?.code}`);
});

await check('GET /api/mock/:slug headers', async () => {
  const { res, body } = await json(`/api/mock/${slug}`);
  assert(res.status === 200, `status ${res.status}`);
  assert(Array.isArray(body) && body.length === 5, 'expected 5 records');
  assert(res.headers.get('x-ghost-chaos') === 'none', `chaos ${res.headers.get('x-ghost-chaos')}`);
  assert(res.headers.get('x-ghost-latency') !== null, 'missing X-Ghost-Latency');
});

await check('20 sequential mock calls', async () => {
  for (let i = 0; i < 20; i += 1) {
    const res = await fetch(`${BASE}/api/mock/${slug}`);
    await res.arrayBuffer();
    assert(res.status === 200, `call ${i + 1} status ${res.status}`);
  }
});

await check('PATCH chaos then mock headers show tags', async () => {
  const { res } = await json(
    `/api/endpoints/${slug}`,
    jsonInit('PATCH', { chaos: { delayMs: 50, errorRate: 0, missingFieldRate: 100 } }),
  );
  assert(res.status === 200, `patch status ${res.status}`);
  const mock = await fetch(`${BASE}/api/mock/${slug}`);
  await mock.arrayBuffer();
  const tag = mock.headers.get('x-ghost-chaos') || '';
  assert(tag.includes('delay=50ms'), `no delay tag: ${tag}`);
  assert(/missing=\d+/.test(tag), `no missing tag: ${tag}`);
  return tag;
});

await check('GET /api/logs?slug= newest first', async () => {
  const { res, body } = await json(`/api/logs?slug=${slug}`);
  assert(res.status === 200, `status ${res.status}`);
  const rows = body?.data;
  assert(Array.isArray(rows) && rows.length >= 22, `only ${rows?.length} entries`);
  for (let i = 1; i < rows.length; i += 1) {
    assert(rows[i - 1].id > rows[i].id, 'not newest first');
  }
  return `${rows.length} entries`;
});

await check('DELETE /api/logs?slug=', async () => {
  const { res, body } = await json(`/api/logs?slug=${slug}`, { method: 'DELETE' });
  assert(res.status === 200, `status ${res.status}`);
  assert(body?.data?.deleted > 0, `deleted ${body?.data?.deleted}`);
  return `deleted=${body.data.deleted}`;
});

await check('DELETE /api/endpoints/:slug -> 204', async () => {
  const res = await fetch(`${BASE}/api/endpoints/${slug}`, { method: 'DELETE' });
  assert(res.status === 204, `status ${res.status}`);
});

let html = '';
await check('GET / serves the dashboard', async () => {
  const res = await fetch(`${BASE}/`);
  html = await res.text();
  assert(res.status === 200, `status ${res.status}`);
  assert(html.includes('<div id="root">'), 'no <div id="root">');
});

await check('index.html asset returns 200', async () => {
  const m = html.match(/(?:src|href)="(\/assets\/[^"]+\.js)"/);
  assert(m, 'no /assets/*.js reference');
  const res = await fetch(BASE + m[1]);
  await res.arrayBuffer();
  assert(res.status === 200, `status ${res.status}`);
  return m[1];
});

if (failed > 0) {
  console.log(`${failed} check(s) failed`);
  process.exit(1);
}
console.log('All smoke checks passed');
