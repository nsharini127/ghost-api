import { Router } from 'express';
import { LIMITS } from '../config.js';
import { HttpError, asyncHandler } from '../lib/errors.js';
import { generateRecords } from '../lib/generator.js';
import { sleep, rollDelay, rollError, applyFieldRemoval, buildChaosTags } from '../lib/chaos.js';

const POSITIVE_INT_RE = /^[0-9]+$/;

function notFound(slug) {
  return new HttpError(404, 'NOT_FOUND', `No ghost haunts "${slug}". This endpoint does not exist.`);
}

function parseCount(raw, fallback) {
  if (raw === undefined) return fallback;
  if (typeof raw !== 'string' || !POSITIVE_INT_RE.test(raw) || Number(raw) < 1) {
    throw new HttpError(400, 'BAD_REQUEST', '`count` must be a positive integer.');
  }
  return Math.min(Number(raw), LIMITS.MAX_RECORDS);
}

export function createMockRouter(repo, { rng = Math.random } = {}) {
  // Delay, then error roll. Returns true when a simulated error was sent.
  async function delayAndMaybeFail(res, endpoint, started) {
    const delayMs = rollDelay(endpoint.chaos);
    await sleep(delayMs);
    const error = rollError(endpoint.chaos, rng);
    if (!error) return { delayMs, sent: false };
    res.set('X-Ghost-Chaos', buildChaosTags({ delayMs, errorStatus: error.status }));
    res.set('X-Ghost-Latency', String(Date.now() - started));
    res.status(error.status).json(error.body);
    return { delayMs, sent: true };
  }

  // Logs after the response finishes; never awaited, failures only reach console.error.
  function logOnFinish(req, res, slug, started) {
    res.on('finish', () => {
      try {
        const header = Number(res.get('X-Ghost-Latency'));
        const entry = {
          slug,
          path: req.originalUrl,
          status: res.statusCode,
          latencyMs: Number.isFinite(header) && res.get('X-Ghost-Latency') !== undefined ? header : Date.now() - started,
          chaos: res.get('X-Ghost-Chaos') || 'none',
        };
        Promise.resolve(repo.insertLog(entry)).catch((err) => console.error('Failed to write log entry:', err));
      } catch (err) {
        console.error('Failed to write log entry:', err);
      }
    });
  }

  const router = Router();

  router.get(
    '/:slug',
    asyncHandler(async (req, res) => {
      const started = Date.now();
      const { slug } = req.params;
      const endpoint = await repo.getEndpointBySlug(slug);
      if (!endpoint) throw notFound(slug);
      logOnFinish(req, res, slug, started);

      const count = parseCount(req.query.count, endpoint.recordCount);
      const { delayMs, sent } = await delayAndMaybeFail(res, endpoint, started);
      if (sent) return;
      const fresh = req.query.fresh === 'true';
      const records = generateRecords(endpoint.schema, count, { slug: endpoint.slug, fresh });

      const out = applyFieldRemoval(records, endpoint.schema, endpoint.chaos, rng);
      res.set('X-Ghost-Chaos', buildChaosTags({ delayMs, missingCount: out.removedCount }));
      res.set('X-Ghost-Latency', String(Date.now() - started));
      res.json(out.records);
    }),
  );

  router.get(
    '/:slug/:id',
    asyncHandler(async (req, res) => {
      const started = Date.now();
      const { slug, id } = req.params;
      const endpoint = await repo.getEndpointBySlug(slug);
      if (!endpoint) throw notFound(slug);
      logOnFinish(req, res, slug, started);

      const position = POSITIVE_INT_RE.test(id) ? Number(id) : NaN;
      if (!Number.isInteger(position) || position < 1 || position > endpoint.recordCount) {
        throw new HttpError(404, 'NOT_FOUND', `No record "${id}" in "${slug}". The spirit is not here.`);
      }

      const { delayMs, sent } = await delayAndMaybeFail(res, endpoint, started);
      if (sent) return;

      const records = generateRecords(endpoint.schema, endpoint.recordCount, {
        slug: endpoint.slug,
        fresh: false,
      });

      const out = applyFieldRemoval([records[position - 1]], endpoint.schema, endpoint.chaos, rng);
      res.set('X-Ghost-Chaos', buildChaosTags({ delayMs, missingCount: out.removedCount }));
      res.set('X-Ghost-Latency', String(Date.now() - started));
      res.json(out.records[0]);
    }),
  );

  return router;
}
