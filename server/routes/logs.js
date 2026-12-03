import { Router } from 'express';
import { LIMITS } from '../config.js';
import { HttpError, asyncHandler } from '../lib/errors.js';

function parseSlug(raw) {
  if (raw === undefined || raw === '') return undefined;
  if (typeof raw !== 'string') {
    throw new HttpError(400, 'BAD_REQUEST', '"slug" must be a single string.');
  }
  return raw;
}

function parseLimit(raw) {
  if (raw === undefined) return LIMITS.LOG_PAGE.DEFAULT;
  if (typeof raw !== 'string' || !/^\d+$/.test(raw) || Number(raw) < 1) {
    throw new HttpError(400, 'BAD_REQUEST', '"limit" must be a positive integer.');
  }
  return Math.min(Number(raw), LIMITS.LOG_PAGE.MAX);
}

export function createLogsRouter(repo) {
  const router = Router();

  router.get(
    '/logs',
    asyncHandler(async (req, res) => {
      const slug = parseSlug(req.query.slug);
      const limit = parseLimit(req.query.limit);
      const logs = await repo.listLogs({ slug, limit });
      res.json({ data: logs });
    }),
  );

  router.delete(
    '/logs',
    asyncHandler(async (req, res) => {
      const slug = parseSlug(req.query.slug);
      const result = await repo.clearLogs({ slug });
      const deleted = typeof result === 'object' && result !== null ? result.deleted : result;
      res.json({ data: { deleted } });
    }),
  );

  return router;
}
