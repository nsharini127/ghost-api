import { Router } from 'express';
import { LIMITS, DEFAULTS } from '../config.js';
import { HttpError, asyncHandler } from '../lib/errors.js';
import { generateRecords } from '../lib/generator.js';
import {
  FIELD_TYPES,
  validateName,
  validateSlug,
  validateSchema,
  validateRecordCount,
  validateChaos,
  generateSlugFromName,
} from '../lib/validate.js';
import { DuplicateSlugError } from '../repo/errors.js';

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function requireBody(req) {
  if (!isPlainObject(req.body)) {
    throw new HttpError(400, 'BAD_REQUEST', 'Request body must be a JSON object.');
  }
  return req.body;
}

function notFound(slug) {
  return new HttpError(404, 'NOT_FOUND', `No endpoint "${slug}" exists.`);
}

export function createEndpointsRouter(repo) {
  const router = Router();

  const present = (req, endpoint) => ({
    ...endpoint,
    mockUrl: `${req.protocol}://${req.get('host')}/api/mock/${endpoint.slug}`,
  });

  const load = async (slug) => {
    const endpoint = await repo.getEndpointBySlug(slug);
    if (!endpoint) throw notFound(slug);
    return endpoint;
  };

  router.get('/health', (req, res) => {
    res.json({ data: { ok: true, storage: repo.storage } });
  });

  router.get('/field-types', (req, res) => {
    const data = FIELD_TYPES.map((type) => {
      const [record] = generateRecords({ value: type }, 1, { slug: 'field-type-example' });
      return { type, example: record.value };
    });
    res.json({ data });
  });

  router.get(
    '/endpoints',
    asyncHandler(async (req, res) => {
      const list = await repo.listEndpoints();
      res.json({ data: list.map((e) => present(req, e)) });
    }),
  );

  router.post(
    '/endpoints',
    asyncHandler(async (req, res) => {
      const body = requireBody(req);
      const name = validateName(body.name);
      const slug = validateSlug(
        body.slug !== undefined && body.slug !== null ? body.slug : generateSlugFromName(name),
      );
      const schema = validateSchema(body.schema);
      const recordCount =
        body.recordCount === undefined
          ? DEFAULTS.RECORD_COUNT
          : validateRecordCount(body.recordCount);
      const chaos = {
        ...DEFAULTS.CHAOS,
        ...(body.chaos === undefined ? {} : validateChaos(body.chaos)),
      };

      if ((await repo.countEndpoints()) >= LIMITS.MAX_ENDPOINTS) {
        throw new HttpError(
          429,
          'GRAVEYARD_FULL',
          `The graveyard is full (${LIMITS.MAX_ENDPOINTS} endpoints). Delete one first.`,
        );
      }

      try {
        const created = await repo.createEndpoint({ slug, name, schema, recordCount, chaos });
        res.status(201).json({ data: present(req, created) });
      } catch (err) {
        if (err instanceof DuplicateSlugError) {
          throw new HttpError(409, 'CONFLICT', `An endpoint with slug "${slug}" already exists.`);
        }
        throw err;
      }
    }),
  );

  router.get(
    '/endpoints/:slug',
    asyncHandler(async (req, res) => {
      res.json({ data: present(req, await load(req.params.slug)) });
    }),
  );

  router.patch(
    '/endpoints/:slug',
    asyncHandler(async (req, res) => {
      const body = requireBody(req);
      await load(req.params.slug);

      const patch = {};
      if (body.name !== undefined) patch.name = validateName(body.name);
      if (body.schema !== undefined) patch.schema = validateSchema(body.schema);
      if (body.recordCount !== undefined) patch.recordCount = validateRecordCount(body.recordCount);
      if (body.chaos !== undefined) patch.chaos = validateChaos(body.chaos);

      const updated = await repo.updateEndpoint(req.params.slug, patch);
      if (!updated) throw notFound(req.params.slug);
      res.json({ data: present(req, updated) });
    }),
  );

  router.delete(
    '/endpoints/:slug',
    asyncHandler(async (req, res) => {
      const removed = await repo.deleteEndpoint(req.params.slug);
      if (!removed) throw notFound(req.params.slug);
      res.status(204).end();
    }),
  );

  router.get(
    '/endpoints/:slug/preview',
    asyncHandler(async (req, res) => {
      const endpoint = await load(req.params.slug);
      const records = generateRecords(endpoint.schema, endpoint.recordCount, {
        slug: endpoint.slug,
        fresh: false,
      });
      res.json({ data: records });
    }),
  );

  return router;
}
