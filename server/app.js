import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { HttpError } from './lib/errors.js';
import { createMockRouter } from './routes/mock.js';
import { createEndpointsRouter } from './routes/endpoints.js';
import { createLogsRouter } from './routes/logs.js';

// Mock and management errors share the `{ error: { code, message, details? } }` shape;
// the mock API simply never wraps successes in `{ data }`.
function sendError(req, res, status, code, message, details) {
  const error = { code, message };
  if (details !== undefined) error.details = details;
  return res.status(status).json({ error });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof HttpError) {
    return sendError(req, res, err.status, err.code, err.message, err.details);
  }
  if (err && err.type === 'entity.parse.failed') {
    return sendError(req, res, 400, 'INVALID_JSON', 'Request body is not valid JSON.');
  }
  if (err && err.type === 'entity.too.large') {
    return sendError(req, res, 400, 'BAD_REQUEST', 'Request body is too large.');
  }
  console.error(err);
  return sendError(req, res, 500, 'INTERNAL_ERROR', 'Something went bump in the night.');
}

const DEFAULT_CLIENT_DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../client/dist');

export function createApp({ repo, rateLimit: rateLimitOptions = {}, clientDist = DEFAULT_CLIENT_DIST }) {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '20kb' }));

  const { max = 300, windowMs = 60_000 } = rateLimitOptions;
  app.use(
    '/api',
    rateLimit({
      windowMs,
      limit: max,
      standardHeaders: true,
      legacyHeaders: false,
      handler: (req, res) =>
        sendError(req, res, 429, 'RATE_LIMITED', 'Too many requests. The spirits need a moment to rest.'),
    }),
  );

  app.use(
    '/api/mock',
    cors({ origin: '*', exposedHeaders: ['X-Ghost-Chaos', 'X-Ghost-Latency'] }),
    createMockRouter(repo),
  );

  app.use('/api', cors(), createEndpointsRouter(repo));

  app.use('/api', cors(), createLogsRouter(repo));

  app.use('/api', (req, res) => {
    sendError(req, res, 404, 'NOT_FOUND', 'Nothing haunts this path.');
  });

  const indexHtml = path.join(clientDist, 'index.html');
  if (clientDist && fs.existsSync(indexHtml)) {
    app.use(express.static(clientDist));
    app.get(/^(?!\/api).*/, (req, res, next) => {
      res.sendFile(indexHtml, (err) => err && next(err));
    });
  }

  app.use(errorHandler);
  return app;
}
