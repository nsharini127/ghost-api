# Implementation Plan: ghost-api-backend

## Overview

JavaScript (ES modules), Node 20+, Express 4. The plan builds one vertical slice first: scaffold, Memory_Repo, Generator, then `GET /api/mock/:slug` working end-to-end with stable data and no chaos. Validation, the Management API, chaos, logging, Postgres, seed data, static client and rate limiting follow. Property tests use `fast-check` inside `node:test` (about 100 runs for pure properties, 20-25 for HTTP properties, delays of 50-100 ms) so `npm test` stays within a few seconds. Each test file starts one app with `createApp` and `app.listen(0)` in `before` and closes it in `after`. The root `test` script stays plain `node --test` and relies on Node's built-in test discovery, so new test files need no registration.

## Tasks

- [x] 1. Scaffold project, config and error helpers
  - [x] 1.1 Create root `package.json` and install dependencies
    - Set `"type": "module"` and the scripts `dev`, `dev:client`, `test`, `build`, `start` exactly as defined in tech.md
    - Add dependencies `express@4`, `pg`, `@faker-js/faker@9`, `cors`, `express-rate-limit`, `dotenv`; add devDependency `fast-check`
    - `test` script: plain `node --test` (Node's built-in test discovery works on Windows; test files are not listed explicitly)
    - Ensure `.gitignore` covers `node_modules` and `.env`
    - _Requirements: 1.1, 13.11_

  - [x] 1.2 Create `server/config.js` and `server/lib/errors.js`
    - `config.js`: export `LIMITS`, `DEFAULTS`, `PORT` (default 3001) as in the design
    - `errors.js`: `HttpError(status, code, message, details?)` and `asyncHandler`
    - Create empty directories `server/lib`, `server/repo`, `server/routes`, `server/db`, `server/tests` (with files as later tasks add them)
    - _Requirements: 1.2, 1.4, 1.5, 6.17_

- [x] 2. Implement the Memory_Repo
  - [x] 2.1 Implement `server/repo/memory.js`
    - Async methods: `countEndpoints`, `listEndpoints` (newest first), `getEndpointBySlug`, `createEndpoint` (throws a `DuplicateSlugError` on duplicate slug), `updateEndpoint`, `deleteEndpoint` (cascades logs), `insertLog` (retain newest 500), `listLogs({ slug, limit })`, `clearLogs({ slug })` (returns count)
    - Endpoints use the camelCase shape from the design (`id`, `slug`, `name`, `schema`, `recordCount`, `chaos`, `createdAt`, `updatedAt`); preserve schema key order
    - _Requirements: 2.3, 2.5, 2.6, 2.7, 2.8, 2.9, 2.10_

  - [x] 2.2 Write property test for duplicate slugs
    - **Property 1: Duplicate slug is always rejected**
    - **Validates: Requirements 2.5**
    - File: `server/tests/repo-memory.test.js`

  - [x] 2.3 Write property test for endpoint ordering
    - **Property 2: Endpoint listing is newest-first**
    - **Validates: Requirements 2.6**

  - [x] 2.4 Write property test for log listing
    - **Property 3: Log listing is newest-first, slug-filtered, and limit-bounded**
    - **Validates: Requirements 2.7**

  - [x] 2.5 Write property test for clearing logs
    - **Property 4: Clearing logs removes exactly the matching entries**
    - **Validates: Requirements 2.8**

  - [x] 2.6 Write property test for log retention
    - **Property 5: Log retention caps at the newest 500**
    - **Validates: Requirements 2.9**

  - [x] 2.7 Write property test for cascade delete
    - **Property 6: Deleting an Endpoint cascades its logs only**
    - **Validates: Requirements 2.10**

- [x] 3. Implement the Generator
  - [x] 3.1 Implement `server/lib/generator.js` and the `FIELD_TYPES` list
    - Create `server/lib/validate.js` containing only the exported ordered `FIELD_TYPES` array (26 canonical names) for now; task 6 completes the file
    - `generateRecords(schema, count, { slug, fresh })`: `FIELD_GENERATORS` table over Faker v9 for all 26 types, per-record seeding (`hash(slug) + index`) so record i is independent of count, random seed when `fresh`, `id` = 1-based position, `date` values anchored to a fixed reference date, fields in Schema order, type names matched case-insensitively
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9_

  - [x] 3.2 Write property test for non-null values
    - **Property 7: Every Field_Type generates a non-null value**
    - **Validates: Requirements 4.1**
    - File: `server/tests/generator.test.js`

  - [x] 3.3 Write property test for deterministic generation
    - **Property 9: Seeded generation is deterministic**
    - **Validates: Requirements 4.3, 4.4, 4.8**

  - [x] 3.4 Write property test for the prefix property
    - **Property 10: Seeded generation has the first-N-prefix property**
    - **Validates: Requirements 4.5**

  - [x] 3.5 Write property test for `id` values
    - **Property 11: Generated `id` field equals 1-based position**
    - **Validates: Requirements 4.7**

  - [x] 3.6 Write property test for field order
    - **Property 12: Record fields follow Schema order**
    - **Validates: Requirements 4.9**

- [x] 4. Mock GET route end-to-end (happy path, no chaos)
  - [x] 4.1 Implement `server/routes/mock.js` and `server/app.js`
    - `createApp({ repo })`: `trust proxy` 1, `express.json({ limit: '20kb' })`, `cors({ origin: '*', exposedHeaders: ['X-Ghost-Chaos', 'X-Ghost-Latency'] })` on `/api/mock`, mock router, final error-handling middleware (`HttpError` first, else generic 500 `INTERNAL_ERROR`, raw JSON shape for `/api/mock` paths)
    - `GET /api/mock/:slug`: 404 spooky raw JSON for unknown slug; `count` (positive integer, capped at 50, else 400 raw JSON), default `recordCount`, `fresh=true`; set `X-Ghost-Chaos: none` and `X-Ghost-Latency`
    - `GET /api/mock/:slug/:id`: id 1..recordCount from the stable collection, else 404 raw JSON
    - No chaos and no logging yet
    - _Requirements: 1.6, 1.7, 6.16, 6.17, 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8, 8.9, 8.10_

  - [x] 4.2 Create a minimal `server/index.js`
    - Load dotenv, create a `Memory_Repo`, call `createApp({ repo })`, listen on `PORT`
    - Lets `npm run dev` serve the mock route early; task 11 replaces it with the final version
    - _Requirements: 1.3, 1.4, 1.8_

  - [x] 4.3 Write property test for returned record count
    - **Property 23: Returned record count follows the `count` parameter**
    - **Validates: Requirements 8.2, 8.3, 8.4**
    - File: `server/tests/mock-routes.test.js` (HTTP, 20-25 runs, one shared app)

  - [x] 4.4 Write property test for single-record lookup
    - **Property 24: Single-record lookup matches the collection**
    - **Validates: Requirements 8.6**

  - [x] 4.5 Write property test for invalid ids
    - **Property 25: Out-of-range or non-integer ids are rejected**
    - **Validates: Requirements 8.7**

  - [x] 4.6 Write property test for unknown slugs
    - **Property 26: Unknown slugs are always 404**
    - **Validates: Requirements 8.8**

  - [x] 4.7 Write property test for response headers
    - **Property 27: Mock responses always carry required headers**
    - **Validates: Requirements 8.9, 8.10**

  - [x] 4.8 Write unit tests for the mock route
    - `Access-Control-Allow-Origin` header, count cap at 50, 400 for invalid `count`, `fresh=true` differs from stable output, single record equals the collection record
    - _Requirements: 13.1, 13.5, 13.6, 13.7_

- [x] 5. Checkpoint - mock route works end-to-end
  - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Input validation
  - [x] 6.1 Complete `server/lib/validate.js`
    - `validateSlug`, `generateSlugFromName` (lowercase, hyphen-joined, max 40 chars), `validateName`, `validateSchema` (non-empty object, max 20 fields, field-name regex, reject `__proto__`/`constructor`/`prototype`, unknown types rejected with allowed list in `details`, canonical casing, builds result without assigning untrusted keys onto `{}` and preserves key order), `validateRecordCount`, `validateChaos` (partial allowed)
    - All failures throw `HttpError(400, 'BAD_REQUEST', ...)`
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 5.10, 6.5_

  - [x] 6.2 Write property test for case-insensitive types
    - **Property 8: Field_Type resolution and storage are case-insensitive**
    - **Validates: Requirements 4.2, 5.10**
    - File: `server/tests/generator.test.js`

  - [x] 6.3 Write property test for slugs
    - **Property 13: Invalid slugs are always rejected**
    - **Validates: Requirements 5.1**
    - File: `server/tests/validate.test.js`

  - [x] 6.4 Write property test for field names
    - **Property 14: Invalid field names are always rejected**
    - **Validates: Requirements 5.2**

  - [x] 6.5 Write property test for reserved names
    - **Property 15: Reserved field names are always rejected**
    - **Validates: Requirements 5.3**

  - [x] 6.6 Write property test for schema shape
    - **Property 16: Malformed Schema shape is always rejected**
    - **Validates: Requirements 5.4**

  - [x] 6.7 Write property test for unknown types
    - **Property 17: Unknown Field_Types are always rejected with guidance**
    - **Validates: Requirements 5.5**

  - [x] 6.8 Write property test for `recordCount`
    - **Property 18: `recordCount` range is enforced**
    - **Validates: Requirements 5.6**

  - [x] 6.9 Write property test for chaos ranges
    - **Property 19: Chaos setting ranges are enforced**
    - **Validates: Requirements 5.7**

  - [x] 6.10 Write property test for `name` length
    - **Property 20: `name` length is enforced**
    - **Validates: Requirements 5.8**

  - [x] 6.11 Write property test for generated slugs
    - **Property 21: Auto-generated slugs are always valid**
    - **Validates: Requirements 6.5**

- [x] 7. Management API
  - [x] 7.1 Implement `server/routes/endpoints.js` and wire it into `app.js`
    - Routes: `GET /api/health` (`{ ok, storage }`), `GET /api/field-types`, `GET/POST /api/endpoints`, `GET/PATCH/DELETE /api/endpoints/:slug`, `GET /api/endpoints/:slug/preview`; success shape `{ data }`, 201 on create, 204 on delete
    - Slug generated from name when omitted, defaults from `DEFAULTS`, `GRAVEYARD_FULL` (429) when 200 endpoints exist, `DuplicateSlugError` translated to 409 `CONFLICT`, `mockUrl` from `req.protocol` and `req.get('host')`, PATCH updates only provided values (partial `chaos` merged), preview returns stable records without chaos and without logging
    - Add `INVALID_JSON` handling for body-parse errors and the `/api` catch-all 404 `NOT_FOUND` before the error handler; all handlers wrapped in `asyncHandler`
    - Repo reports its storage name (`memory` or `postgres`) for the health route
    - _Requirements: 5.9, 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 6.9, 6.10, 6.13, 6.14, 6.15, 6.17, 12.3_

  - [x] 7.2 Write property test for partial PATCH
    - **Property 22: Partial PATCH updates only the provided fields**
    - **Validates: Requirements 6.8**
    - File: `server/tests/endpoints-routes.test.js` (HTTP, 20-25 runs)

  - [x] 7.3 Write unit tests for the Management API
    - Create then fetch, 204 on delete, defaults applied, slug auto-generation, health and field-types shape, 409 duplicate slug, 400 invalid schema, 400/`INVALID_JSON` on bad JSON, 404 unknown slug, `GRAVEYARD_FULL` at 200 endpoints, preview does not create logs
    - _Requirements: 13.4, 13.8, 6.14, 6.15, 5.9_

- [x] 8. Chaos engine wired into the mock route
  - [x] 8.1 Implement `server/lib/chaos.js`
    - `sleep`, `rollDelay`, `rollError(chaos, rng)` (uniform pick among 500 `POSSESSED`, 502 `SPIRIT_INTERCEPTED`, 503 `GHOSTED`, 429 `TOO_MANY_SPIRITS`; body `{ error: { code, message, simulated: true } }`), `applyFieldRemoval(records, schema, chaos, rng)` (never removes `id`-typed fields, counts removed), `buildChaosTags`
    - Injectable `rng`; treat all inputs as data only
    - _Requirements: 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 9.9, 9.10, 9.11_

  - [x] 8.2 Wire chaos into `server/routes/mock.js`
    - Order: delay, error roll, record generation, field removal
    - Simulated errors return the raw body and status; set `X-Ghost-Chaos` to the tags and `X-Ghost-Latency` to elapsed ms in all cases
    - Apply chaos to the collection route only where the contract requires it; the single-record route reads the stable collection and applies the same chaos pipeline
    - _Requirements: 9.1, 9.2, 9.3, 9.7, 9.10, 8.10_

  - [x] 8.3 Write property test for the error roll
    - **Property 29: Error roll fires exactly when the draw is within the configured rate**
    - **Validates: Requirements 9.3, 9.4, 9.5, 9.6**
    - File: `server/tests/chaos.test.js` (pure, 100 runs)

  - [x] 8.4 Write property test for field removal
    - **Property 30: Field removal matches the configured rate, except `id` fields**
    - **Validates: Requirements 9.7, 9.8, 9.9**

  - [x] 8.5 Write property test for chaos tags
    - **Property 31: Chaos tag formatting is correct for every combination**
    - **Validates: Requirements 9.10**

  - [x] 8.6 Write property test for delay
    - **Property 28: Configured delay is always honored**
    - **Validates: Requirements 9.2**
    - HTTP, 20 runs, delays of 50-100 ms only

  - [x] 8.7 Write unit tests for chaos behavior over HTTP
    - `errorRate` 100 always returns a Simulated_Error with `simulated: true`, `missingFieldRate` 100 keeps only `id` fields, configured delay applied, preview ignores chaos
    - _Requirements: 13.9, 13.10_

- [x] 9. Request logging
  - [x] 9.1 Add logging to `server/routes/mock.js`
    - After the response is sent, call `repo.insertLog({ slug, path (with query string), status, latencyMs, chaos })` without awaiting it before responding
    - Catch `insertLog` failures and write them to the server log only
    - No Log_Entry for Management_API or preview requests
    - _Requirements: 10.1, 10.2, 10.3, 10.4_

  - [x] 9.2 Implement `server/routes/logs.js` and wire it into `app.js`
    - `GET /api/logs` (`slug`, `limit` default 50, capped at 200) and `DELETE /api/logs` (`slug` optional, returns `{ data: { deleted } }`), both with `asyncHandler`
    - _Requirements: 6.11, 6.12, 6.17_

  - [x] 9.3 Write property test for log accuracy
    - **Property 32: Logged entries reflect the actual request and outcome**
    - **Validates: Requirements 10.1**
    - File: `server/tests/logs.test.js` (HTTP, 20-25 runs)

  - [x] 9.4 Write unit tests for logging
    - Logs recorded and listed newest first, `limit` capped at 200, logs cleared by slug and all, response completes when `insertLog` is slow or rejects
    - _Requirements: 13.10, 10.2, 10.3_

- [x] 10. Postgres repo and schema
  - [x] 10.1 Create `server/db/schema.sql`
    - `endpoints` and `request_logs` tables from the design with `CREATE TABLE IF NOT EXISTS`, `schema JSON`, CHECK constraints, `endpoint_id` FK with `ON DELETE CASCADE`
    - _Requirements: 3.1, 3.2, 3.3, 3.4_

  - [x] 10.2 Implement `server/repo/postgres.js`
    - `pg` Pool, parameterized queries only, applies `schema.sql` on startup, same async methods, return shapes and duplicate-slug error as the Memory_Repo, snake_case to camelCase mapping inside the repo, schema written and read as JSON text to preserve key order, log retention to 500 and cascade on delete
    - _Requirements: 2.1, 2.3, 2.5, 2.6, 2.7, 2.8, 2.9, 2.10, 3.5, 6.16_

  - [x] 10.3 Implement `server/repo/index.js`
    - `createRepo({ databaseUrl })`: Postgres when set, otherwise Memory_Repo with a console warning that data is not persisted
    - _Requirements: 2.1, 2.2_

  - [x] 10.4 Write Postgres repo tests
    - Run the same repo contract against `repo/postgres.js` only when `TEST_DATABASE_URL` is set (`{ skip: !process.env.TEST_DATABASE_URL }`), including key order preservation and CHECK constraints
    - File: `server/tests/repo-postgres.test.js`
    - _Requirements: 2.3, 3.3, 3.5_

- [x] 11. Seed data, static client, SPA fallback and rate limiting
  - [x] 11.1 Implement `server/repo/seed.js`
    - `seedDemoData(repo)`: only when `countEndpoints() === 0`; Users and Products with chaos 0/0/0, Haunted Posts with 1200/25/20; skip when `SEED_DEMO` is `false`
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5_

  - [x] 11.2 Finalize `server/index.js`
    - Load dotenv, `createRepo({ databaseUrl: process.env.DATABASE_URL })`, seed (unless `SEED_DEMO=false`), `createApp({ repo })`, listen on `PORT`; nothing else
    - _Requirements: 1.3, 1.4, 1.8, 2.1, 2.2, 11.1_

  - [x] 11.3 Add static client, SPA fallback and rate limiting to `server/app.js`
    - `express-rate-limit` on `/api`: 300 per minute per IP, custom handler returning 429 `RATE_LIMITED` in the Management_API error shape (limit configurable through `createApp` options for tests)
    - When `client/dist` exists: serve it statically and return `index.html` for non-`/api` GET paths that match no file
    - _Requirements: 7.1, 7.2, 12.1, 12.2, 12.3_

  - [x] 11.4 Write app and seed tests
    - Rate limit triggers with a lowered test limit and returns `RATE_LIMITED`, unmatched `/api/*` returns 404 `NOT_FOUND`, SPA fallback and static serving with a temporary dist directory, seed creates three endpoints with the stated chaos values and leaves existing endpoints unchanged
    - File: `server/tests/app.test.js`
    - _Requirements: 7.1, 7.2, 11.1, 11.2, 11.3, 11.5, 12.1, 12.2, 12.3_

- [x] 12. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.
  - Confirm the root `test` script is plain `node --test` and discovers every test file under `server/tests`

- [x] 13. Use only picsum.photos URLs for the image Field_Type
  - Change the `image` entry in `FIELD_GENERATORS` in `server/lib/generator.js` to `faker.image.urlPicsumPhotos()` so values are `https://picsum.photos/seed/<token>/<w>/<h>` built from the seeded Faker instance
  - Add a property test in `server/tests/generator.test.js`: for any slug and count, every generated `image` value matches `^https://picsum\.photos/seed/[^/]+/\d+/\d+$`, and seeded generation (without `fresh`) returns identical values on repeat
  - Existing properties 7-12 must keep passing
  - Run `npm test` and confirm all tests pass
  - _Requirements: 4.1, 4.3, 4.4, 4.10_

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP
- Each task references specific requirements for traceability
- Property tests validate the 32 correctness properties from design.md, one sub-task per property
- Property 8 lives in `generator.test.js` but runs after the Validator exists (task 6)
- Sub-tasks writing to the same file are placed in separate waves
- Run `npm test` for a single execution; do not start dev servers from tasks

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["2.1", "3.1"] },
    { "id": 3, "tasks": ["2.2", "3.2", "4.1"] },
    { "id": 4, "tasks": ["2.3", "3.3", "4.2"] },
    { "id": 5, "tasks": ["2.4", "3.4", "4.3"] },
    { "id": 6, "tasks": ["2.5", "3.5", "4.4"] },
    { "id": 7, "tasks": ["2.6", "3.6", "4.5"] },
    { "id": 8, "tasks": ["2.7", "4.6"] },
    { "id": 9, "tasks": ["4.7"] },
    { "id": 10, "tasks": ["4.8"] },
    { "id": 11, "tasks": ["5"] },
    { "id": 12, "tasks": ["6.1"] },
    { "id": 13, "tasks": ["6.2", "6.3", "7.1"] },
    { "id": 14, "tasks": ["6.4", "7.2"] },
    { "id": 15, "tasks": ["6.5", "7.3"] },
    { "id": 16, "tasks": ["6.6", "8.1"] },
    { "id": 17, "tasks": ["6.7", "8.2"] },
    { "id": 18, "tasks": ["6.8", "8.3"] },
    { "id": 19, "tasks": ["6.9", "8.4"] },
    { "id": 20, "tasks": ["6.10", "8.5"] },
    { "id": 21, "tasks": ["6.11", "8.6"] },
    { "id": 22, "tasks": ["8.7"] },
    { "id": 23, "tasks": ["9.1", "10.1"] },
    { "id": 24, "tasks": ["9.2", "10.2"] },
    { "id": 25, "tasks": ["9.3", "10.3"] },
    { "id": 26, "tasks": ["9.4", "10.4"] },
    { "id": 27, "tasks": ["11.1", "11.3"] },
    { "id": 28, "tasks": ["11.2", "11.4"] },
    { "id": 29, "tasks": ["12"] },
    { "id": 30, "tasks": ["13"] }
  ]
}
```
