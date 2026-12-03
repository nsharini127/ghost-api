---
inclusion: always
---

# Tech stack and conventions

## Stack
- JavaScript only (no TypeScript). ES modules (`"type": "module"`, `import`/`export`) everywhere.
- Backend: Node 20+, Express 4 (not 5), `pg`, `@faker-js/faker` v9, `cors`, `express-rate-limit`, `dotenv`.
- Frontend: React + Vite + Tailwind CSS v4 (`@tailwindcss/vite` plugin, `@import "tailwindcss";` in CSS) + `lucide-react`. No component libraries, no state libraries.
- Database: hosted Postgres (Neon) via `DATABASE_URL`. If `DATABASE_URL` is unset, the server falls back to an in-memory store with the same interface (local dev + tests need no database).
- Tests: Node's built-in `node:test` + `assert`, using global `fetch` against `app.listen(0)`. No Jest/Mocha/supertest. Property-based tests may use `fast-check` (the only allowed extra dev dependency for tests), run inside `node:test` with about 100 runs per property so `npm test` stays fast.
- Deploy: one Render web service. Express serves `client/dist` and the API from the same origin.

## Root package.json scripts (keep these names)
- `dev`: `node --watch server/index.js` (API on :3001)
- `dev:client`: `npm run dev --prefix client` (Vite on :5173, proxies `/api` to :3001)
- `test`: plain `node --test`, relying on Node's built-in test discovery (works on Windows); test files do not need to be listed explicitly
- `build`: `npm install --prefix client --include=dev && npm run build --prefix client` (`--include=dev` because Render sets NODE_ENV=production)
- `start`: `node server/index.js`

## Backend conventions (server/)
- `createApp({ repo })` in `server/app.js` builds the Express app; `server/index.js` only loads env, creates the repo and listens. This keeps the app testable with the in-memory repo.
- Storage goes through a repo object (`server/repo/postgres.js` and `server/repo/memory.js` with identical async methods). Routes never write SQL directly.
- Express 4 does not catch async errors: wrap every async handler with an `asyncHandler` helper and throw an `HttpError(status, code, message, details?)` for expected errors.
- Management API: success `{ "data": ... }`; errors `{ "error": { "code", "message", "details?" } }` via one error-handling middleware.
- Mock API (`/api/mock/*`) returns raw JSON like a real backend; simulated chaos errors include `"simulated": true`.
- Postgres: store the endpoint schema in a `JSON` column, not `JSONB` (JSONB reorders keys and the user's field order must be preserved). Apply `schema.sql` with `CREATE TABLE IF NOT EXISTS` on startup.
- Never `eval` or execute anything from user input. Schemas are data only. Reject `__proto__`, `constructor`, `prototype` as field names.
- `app.set('trust proxy', 1)` (Render proxy), JSON body limit 20kb.

## Frontend conventions (client/)
- All management-API calls go through `client/src/lib/api.js` (fetch wrapper that unwraps `{ data }` and throws an Error carrying `code`/`message`). The Playground calls `/api/mock/*` directly with `fetch`, like a real third-party app.
- Function components in `client/src/components/`, one per file, PascalCase names; hooks in `client/src/hooks/`.
- Every data view has loading, empty and error states.
- Theme colours live in `@theme` / CSS variables in `client/src/index.css`, not hardcoded hex across components.
- Subtle animations only (opacity/transform). Usability first.
