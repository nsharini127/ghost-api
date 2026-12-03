import express from 'express';
import cors from 'cors';
import { HttpError } from './lib/errors.js';
import { createMockRouter } from './routes/mock.js';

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

export function createApp({ repo }) {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '20kb' }));

  app.use(
    '/api/mock',
    cors({ origin: '*', exposedHeaders: ['X-Ghost-Chaos', 'X-Ghost-Latency'] }),
    createMockRouter(repo),
  );

  app.use(errorHandler);
  return app;
}
