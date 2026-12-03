import { Router } from 'express';
import { LIMITS } from '../config.js';
import { HttpError, asyncHandler } from '../lib/errors.js';
import { generateRecords } from '../lib/generator.js';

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

export function createMockRouter(repo) {
  const router = Router();

  router.get(
    '/:slug',
    asyncHandler(async (req, res) => {
      const started = Date.now();
      const { slug } = req.params;
      const endpoint = await repo.getEndpointBySlug(slug);
      if (!endpoint) throw notFound(slug);

      const count = parseCount(req.query.count, endpoint.recordCount);
      const fresh = req.query.fresh === 'true';
      const records = generateRecords(endpoint.schema, count, { slug: endpoint.slug, fresh });

      res.set('X-Ghost-Chaos', 'none');
      res.set('X-Ghost-Latency', String(Date.now() - started));
      res.json(records);
    }),
  );

  router.get(
    '/:slug/:id',
    asyncHandler(async (req, res) => {
      const started = Date.now();
      const { slug, id } = req.params;
      const endpoint = await repo.getEndpointBySlug(slug);
      if (!endpoint) throw notFound(slug);

      const position = POSITIVE_INT_RE.test(id) ? Number(id) : NaN;
      if (!Number.isInteger(position) || position < 1 || position > endpoint.recordCount) {
        throw new HttpError(404, 'NOT_FOUND', `No record "${id}" in "${slug}". The spirit is not here.`);
      }

      const records = generateRecords(endpoint.schema, endpoint.recordCount, {
        slug: endpoint.slug,
        fresh: false,
      });

      res.set('X-Ghost-Chaos', 'none');
      res.set('X-Ghost-Latency', String(Date.now() - started));
      res.json(records[position - 1]);
    }),
  );

  return router;
}
