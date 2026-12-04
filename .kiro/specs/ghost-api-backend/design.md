# Design Document

## Overview

The Backend is a single Express 4 application that does three jobs behind one HTTP server: a Management API for CRUD on mock endpoint definitions, a Mock API that serves Faker-generated data with optional chaos injection, and a static file server for the built dashboard. Storage goes through a Repo interface with two implementations (Postgres, in-memory) that are wire-compatible, so the app, its routes and its tests never know which one is active.

The design is ordered so that the simplest vertical slice — `GET /api/mock/:slug` returning stable Faker data from the Memory_Repo — works before Postgres, chaos, logging or the dashboard exist. This matches the intended task breakdown: scaffold → memory repo → generator → mock route (happy path) → management routes → validation → chaos → logging → Postgres → seed data → static client → polish.

## Architecture

```mermaid
graph TD
    Client[Dashboard / Mock API caller] -->|HTTP| App[server/app.js: createApp]
    App --> MW1[json body limit 20kb]
    App --> MW2[rate limiter /api]
    App --> Routes
    subgraph Routes
        R1[routes/endpoints.js]
        R2[routes/logs.js]
        R3[routes/mock.js]
    end
    Routes --> Lib
    subgraph Lib
        L1[lib/validate.js]
        L2[lib/generator.js]
        L3[lib/chaos.js]
        L4[lib/errors.js]
    end
    Routes --> Repo[(Repo interface)]
    Repo --> PG[repo/postgres.js]
    Repo --> MEM[repo/memory.js]
    App --> Static[client/dist static + SPA fallback]
    App --> ErrMW[error-handling middleware]
```

`server/index.js` is the only file that reads `process.env`, decides which Repo to construct, seeds demo data, and calls `app.listen`. `createApp({ repo })` in `server/app.js` wires middleware, mounts routers and the error handler, and returns the app without listening — this is what tests import directly with `app.listen(0)`.

### Request flow for `GET /api/mock/:slug`

```mermaid
sequenceDiagram
    participant C as Caller
    participant R as routes/mock.js
    participant Repo as Repo
    participant Chaos as lib/chaos.js
    participant Gen as lib/generator.js

    C->>R: GET /api/mock/users?count=5
    R->>Repo: getEndpointBySlug("users")
    Repo-->>R: Endpoint | undefined
    alt not found
        R-->>C: 404 raw JSON error
    else found
        R->>Chaos: applyChaos(endpoint, { count, fresh })
        Chaos->>Chaos: delay (await sleep)
        Chaos->>Chaos: roll error
        alt error rolled
            Chaos-->>R: { error: {...}, tags }
            R-->>C: simulated error status + body
        else no error
            Chaos->>Gen: generate(schema, count, seed)
            Gen-->>Chaos: records
            Chaos->>Chaos: remove fields per missingFieldRate
            Chaos-->>R: { records, tags, latencyMs }
            R-->>C: 200 records (headers: X-Ghost-Chaos, X-Ghost-Latency)
        end
        R->>Repo: insertLog(...) (fire-and-forget, after response sent)
    end
```

## Components and Interfaces

### `server/config.js`

Exports a single `LIMITS`/`DEFAULTS` object (plain constants, no classes):

```js
export const LIMITS = {
  MAX_RECORDS: 50,
  MAX_FIELDS: 20,
  MAX_ENDPOINTS: 200,
  DELAY_MS: { MIN: 0, MAX: 3000 },
  RATE_PCT: { MIN: 0, MAX: 100 },
  MAX_RETAINED_LOGS: 500,
  LOG_PAGE: { DEFAULT: 50, MAX: 200 },
  NAME_MAX_LEN: 80,
  SLUG_MAX_LEN: 40,
  FIELD_NAME_RE: /^[A-Za-z_][A-Za-z0-9_]{0,39}$/,
  SLUG_RE: /^[a-z0-9]+(-[a-z0-9]+)*$/,
  RESERVED_FIELD_NAMES: ['__proto__', 'constructor', 'prototype'],
};

export const DEFAULTS = {
  RECORD_COUNT: 10,
  CHAOS: { delayMs: 0, errorRate: 0, missingFieldRate: 0 },
};

export const PORT = process.env.PORT ?? 3001;
```

Every other module imports limits from here; no magic numbers elsewhere.

### `server/lib/errors.js`

```js
export class HttpError extends Error {
  constructor(status, code, message, details) { ... } // sets this.status, this.code, this.details
}

export function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}
```

The error-handling middleware (last `app.use` in `app.js`) checks `err instanceof HttpError`, else logs the error server-side and responds 500 `INTERNAL_ERROR` with a generic message — never a stack trace or connection string.

### `server/lib/validate.js`

Pure functions, each throwing `HttpError` on failure, no I/O:

- `validateSlug(slug)` — regex + length (Req 5.1)
- `generateSlugFromName(name)` — lowercase, non-alphanumeric runs → single hyphen, trim hyphens (Req 6.5)
- `validateName(name)` — non-empty, ≤ 80 chars (Req 5.8)
- `validateSchema(schema)` — object, 1-20 fields, valid field names, rejects `__proto__`/`constructor`/`prototype`, valid Field_Types, canonicalizes type casing, returns a new object preserving key order (Req 5.2-5.5, 5.10)
- `validateRecordCount(n)` — integer 1-50 (Req 5.6)
- `validateChaos(partialChaos)` — each of `delayMs`/`errorRate`/`missingFieldRate` integer in range when present (Req 5.7)
- `FIELD_TYPES` — ordered array of the 26 canonical type names, exported for both validation and the `/api/field-types` route

Because `validateSchema` must reject prototype-polluting keys and never widen an object's prototype, it builds the sanitized schema with `Object.create(null)` or `Map`-then-plain-object conversion rather than assigning onto `{}` directly from untrusted keys — this removes any risk from `__proto__` as a key even before the explicit rejection check runs.

### `server/lib/generator.js`

```js
export function generateRecords(schema, count, { slug, fresh }) { ... } // returns array of plain objects, Schema field order preserved
```

- Builds a seed string from `slug` when `!fresh`; uses a time/random seed when `fresh`.
- Uses a seeded PRNG via Faker's own seeding (`faker.seed(numericSeed)`, re-seeded deterministically per record index) so record *i* is reproducible independent of how many records are requested — this is what gives the first-N-prefix property (Req 4.5). Concretely: derive a numeric seed per record as `hash(slug) + index`, call `faker.seed(thatValue)` before generating that one record. This makes record generation for index *i* independent of `count`.
- `FIELD_GENERATORS`: a lookup table `{ [canonicalTypeName]: (fakerInstance) => value }` covering all 26 Field_Types (Req 4.1). `id` is special-cased after the table lookup: always set to `index + 1`, overriding whatever the table would produce, so it is exempt from seeding concerns.
- `date` fields use a fixed reference date (e.g. anchor `2024-01-01T00:00:00Z` passed as `refDate` to `faker.date.*`) so output does not drift with the real calendar date (Req 4.8).
- Field order in each returned record follows `Object.keys(schema)` order (Req 4.9).
- The `image` type uses `faker.image.urlPicsumPhotos()` (not `faker.image.url()`, which can pick loremflickr.com hosts that fail to load in browsers). Values have the form `https://picsum.photos/seed/<seeded token>/<w>/<h>` with no query string. The token and dimensions come from the seeded Faker instance, so the same slug, Schema and index without `fresh` yield an identical URL (Req 4.10).

### `server/lib/chaos.js`

```js
export function rollDelay(chaos) { ... }           // returns delayMs to wait (0 if none)
export async function sleep(ms) { ... }
export function rollError(chaos, rng) { ... }       // returns a simulated-error descriptor or null
export function applyFieldRemoval(records, schema, chaos, rng) { ... } // returns { records, removedCount }
export function buildChaosTags({ delayMs, errorStatus, missingCount }) { ... } // returns string per Req 9.10
```

- Order of operations matches Req 9.1 exactly: delay → error roll → (if no error) record generation → field removal. The route composes these; `chaos.js` exposes the individual steps as pure/testable functions (`rollError` and `applyFieldRemoval` take an injectable `rng` function returning `[0,1)` so tests can force outcomes without flaky randomness).
- `rollError` picks uniformly among the four Simulated_Error statuses (500 `POSSESSED`, 502 `SPIRIT_INTERCEPTED`, 503 `GHOSTED`, 429 `TOO_MANY_SPIRITS`) only when the probability roll succeeds.
- `applyFieldRemoval` iterates each record's non-`id` fields independently (per-field Bernoulli trial at `missingFieldRate` percent), guarantees any field whose Schema type is `id` is never deleted regardless of roll (Req 9.9), and counts total fields removed across the whole response. It does not mutate its input and returns `{ records, removedCount }`; `removedCount` feeds the `missing=<count>` tag.
- Never evaluates, parses-as-code, or `eval`s any Schema or Chaos value — all values are treated as plain data inputs to generator/removal logic (Req 9.11).

### `server/repo/` (Repo interface)

Both implementations expose the same async method set; routes depend only on this shape:

```js
countEndpoints()                      // -> number
listEndpoints()                       // -> Endpoint[] newest first
getEndpointBySlug(slug)               // -> Endpoint | undefined
createEndpoint(data)                  // -> Endpoint; throws DuplicateSlugError on conflict
updateEndpoint(slug, patch)           // -> Endpoint | undefined
deleteEndpoint(slug)                  // -> boolean (also cascades its logs)
insertLog(entry)                      // -> void; trims to MAX_RETAINED_LOGS newest
listLogs({ slug, limit })             // -> LogEntry[] newest first
clearLogs({ slug })                   // -> number deleted
```

`createEndpoint` signals a duplicate slug via a distinguishable error (a `DuplicateSlugError` class, or a `{ code: 'DUPLICATE_SLUG' }` tagged error) that `routes/endpoints.js` catches and converts to `HttpError(409, 'CONFLICT', ...)`. Keeping this translation in the route, not the repo, keeps the repo storage-agnostic and keeps `HttpError` (an Express-facing concept) out of `repo/`.

- **`repo/memory.js`**: arrays/Maps in module-closure state, synchronous logic wrapped in `async` to match the interface. Simplest to implement first and what the initial mock-route task depends on.
- **`repo/postgres.js`**: a `pg` Pool, parameterized queries only (no string-built SQL), `schema` column written/read as JSON text so Postgres preserves key order (`JSON`, not `JSONB`, per Req 3.2). Applies `db/schema.sql` with `CREATE TABLE IF NOT EXISTS` on construction/startup.
- **`repo/index.js`**: `createRepo({ databaseUrl })` picks Postgres when `databaseUrl` is set, else Memory, and logs a warning in the memory case (Req 2.1-2.2). This is the only place that branches on `DATABASE_URL`.
- **`repo/seed.js`**: `seedDemoData(repo)` — inserts the three demo Endpoints only when `countEndpoints() === 0` (Req 11.1, 11.5); builds Haunted Posts with chaos `{1200, 25, 20}` and Users/Products with `{0,0,0}` (Req 11.2-11.3), with `recordCount` 10 for Users, 12 for Products and 8 for Haunted Posts (Req 11.1).

### `server/routes/mock.js` (built early, first functional slice)

- `GET /api/mock/:slug` — look up Endpoint; 404 with spooky body if missing; else run the chaos/generator pipeline, set `X-Ghost-Chaos`/`X-Ghost-Latency`, respond, then log asynchronously without delaying the response.
- `GET /api/mock/:slug/:id` — validates `:id` is an integer in `[1, recordCount]`; generates the full stable (non-fresh) collection and returns the record at that position, so it is always consistent with the collection endpoint (Req 8.6).
- CORS: `cors()` middleware mounted specifically on `/api/mock` with `origin: '*'` and `exposedHeaders: ['X-Ghost-Chaos', 'X-Ghost-Latency']`.
- This router has zero dependency on `routes/endpoints.js` or `routes/logs.js` beyond the shared Repo, so it can be built, wired into `app.js`, and tested end-to-end against the Memory_Repo before any Management API route exists — satisfying the "mock GET works first" ordering constraint.

### `server/routes/endpoints.js`

Implements all of Requirement 6 except health/field-types (those are simple enough to inline or share a `routes/meta.js`, design keeps them in `endpoints.js` for one fewer file): `GET /api/health`, `GET /api/field-types`, `GET /api/endpoints`, `POST /api/endpoints`, `GET /api/endpoints/:slug`, `PATCH /api/endpoints/:slug`, `DELETE /api/endpoints/:slug`, `GET /api/endpoints/:slug/preview`. Every handler is wrapped in `asyncHandler`. `mockUrl` is computed per-request as `${req.protocol}://${req.get('host')}/api/mock/${slug}` so it's correct behind Render's proxy (`trust proxy` is set).

### `server/routes/logs.js`

`GET /api/logs`, `DELETE /api/logs`, both thin wrappers over `repo.listLogs` / `repo.clearLogs` with query parsing (`limit` default 50 capped at 200) and `asyncHandler`.

### `server/app.js`

```js
export function createApp({ repo }) {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '20kb' }));          // INVALID_JSON on parse failure, see Error Handling
  app.use('/api', rateLimit({ windowMs: 60_000, max: 300, ... }));
  app.use('/api/mock', cors({ origin: '*', exposedHeaders: [...] }), mockRouter(repo));
  app.use('/api/endpoints', endpointsRouter(repo));
  app.use('/api/logs', logsRouter(repo));
  app.use('/api/health', ...); app.use('/api/field-types', ...);
  if (existsSync(clientDistPath)) { app.use(express.static(clientDistPath)); app.get(/^(?!\/api).*/, serveIndexHtml); }
  app.use('/api', notFoundHandler);                   // 404 NOT_FOUND for unmatched /api/*
  app.use(errorHandlerMiddleware);                     // last: catches HttpError and everything else
  return app;
}
```

### `server/index.js`

```js
import 'dotenv/config';
import { createApp } from './app.js';
import { createRepo } from './repo/index.js';
import { seedDemoData } from './repo/seed.js';
import { PORT } from './config.js';

const repo = createRepo({ databaseUrl: process.env.DATABASE_URL });
if (process.env.SEED_DEMO !== 'false') await seedDemoData(repo);
const app = createApp({ repo });
app.listen(PORT);
```

## Data Models

### Endpoint (as returned by the Management API)

| Field | Type | Notes |
|---|---|---|
| `id` | number | Postgres serial / memory incrementing counter |
| `slug` | string | unique, matches `SLUG_RE` |
| `name` | string | 1-80 chars |
| `schema` | object | ordered field-name → canonical Field_Type map |
| `recordCount` | number | 1-50 |
| `chaos` | `{ delayMs, errorRate, missingFieldRate }` | each within its range |
| `createdAt` | ISO string | |
| `updatedAt` | ISO string | |
| `mockUrl` | string | computed per-request, not stored |

Internally the repo stores the same shape minus `mockUrl` (plus, in Postgres, snake_case columns `record_count`, `delay_ms`, `error_rate`, `missing_field_rate`, `created_at`, `updated_at` that the repo maps to/from the camelCase shape — this mapping lives entirely inside `repo/postgres.js` so routes only ever see camelCase).

### LogEntry

| Field | Type | Notes |
|---|---|---|
| `id` | number | |
| `slug` | string | |
| `path` | string | includes query string |
| `status` | number | HTTP status sent to the mock caller |
| `latencyMs` | number | |
| `chaos` | string | Chaos_Tags string, `"none"` or comma-joined tags |
| `createdAt` | ISO string | |

### Postgres schema (`server/db/schema.sql`)

```sql
CREATE TABLE IF NOT EXISTS endpoints (
  id SERIAL PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  schema JSON NOT NULL,
  record_count INTEGER NOT NULL CHECK (record_count BETWEEN 1 AND 50),
  delay_ms INTEGER NOT NULL DEFAULT 0 CHECK (delay_ms BETWEEN 0 AND 3000),
  error_rate INTEGER NOT NULL DEFAULT 0 CHECK (error_rate BETWEEN 0 AND 100),
  missing_field_rate INTEGER NOT NULL DEFAULT 0 CHECK (missing_field_rate BETWEEN 0 AND 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS request_logs (
  id SERIAL PRIMARY KEY,
  endpoint_id INTEGER REFERENCES endpoints(id) ON DELETE CASCADE,
  slug TEXT NOT NULL,
  path TEXT NOT NULL,
  status INTEGER NOT NULL,
  latency_ms INTEGER NOT NULL,
  chaos TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

`schema` is deliberately `JSON`, not `JSONB` — Postgres preserves the exact text (and therefore key order) of a `JSON` column, whereas `JSONB` normalizes and reorders keys, which would violate Req 3.5 and 4.9.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

The properties below were formed from the prework analysis and then reduced to remove redundancy: the four chaos-error properties (9.3, 9.4, 9.5, 9.6) collapse into one property parameterized by an injectable RNG, the missing-field properties (9.7, 9.8) collapse into one, the date-generation property (4.8) is subsumed by the general seeded-stability property (4.3/4.4) since dates are generated the same way as any other seeded field, and the schema-casing property (5.10) is folded into the case-insensitive-type-resolution property (4.2) since they describe the same validator behavior from input and output sides.

### Property 1: Duplicate slug is always rejected

For any Repo and any slug already held by an existing Endpoint, calling `createEndpoint` again with that slug SHALL fail with a duplicate-slug signal, regardless of the rest of the endpoint data.

**Validates: Requirements 2.5**

### Property 2: Endpoint listing is newest-first

For any sequence of Endpoints created in the Repo, `listEndpoints` SHALL return them ordered by `createdAt` descending.

**Validates: Requirements 2.6**

### Property 3: Log listing is newest-first, slug-filtered, and limit-bounded

For any sequence of inserted Log_Entries across any set of slugs, and for any optional `slug` filter and any `limit`, `listLogs` SHALL return entries ordered newest first, SHALL include only entries matching `slug` when a slug is given, and SHALL return no more than `limit` entries.

**Validates: Requirements 2.7**

### Property 4: Clearing logs removes exactly the matching entries

For any set of stored Log_Entries and any optional `slug`, `clearLogs` SHALL remove exactly the entries matching that slug (or all entries when no slug is given), SHALL return a count equal to the number removed, and SHALL leave all non-matching entries untouched.

**Validates: Requirements 2.8**

### Property 5: Log retention caps at the newest 500

For any number of Log_Entries inserted via `insertLog`, after all insertions the Repo SHALL retain only the 500 most recently inserted entries.

**Validates: Requirements 2.9**

### Property 6: Deleting an Endpoint cascades its logs only

For any Repo containing multiple Endpoints each with associated Log_Entries, deleting one Endpoint SHALL remove all Log_Entries for its slug and SHALL leave Log_Entries of every other slug unchanged.

**Validates: Requirements 2.10**

### Property 7: Every Field_Type generates a non-null value

For all 26 canonical Field_Types, generating a value for that type SHALL produce a non-null, non-undefined value.

**Validates: Requirements 4.1**

### Property 8: Field_Type resolution and storage are case-insensitive

For any Field_Type name string in any casing variation (e.g. `"email"`, `"EMAIL"`, `"EmAiL"`), the Validator SHALL resolve it to the same canonical generator and SHALL store the canonical casing in the saved Schema.

**Validates: Requirements 4.2, 5.10**

### Property 9: Seeded generation is deterministic

For any slug and Schema, generating records twice without `fresh` SHALL produce identical lists of records, including identical values for `date` fields regardless of the real calendar date at generation time.

**Validates: Requirements 4.3, 4.4, 4.8**

### Property 10: Seeded generation has the first-N-prefix property

For any slug, Schema, and counts N and M with N less than M, the first N records of the M-record generation SHALL equal the N-record generation for that same slug and Schema.

**Validates: Requirements 4.5**

### Property 11: Generated `id` field equals 1-based position

For any Schema containing a field of type `id` and any record count, every generated record's `id` field SHALL equal that record's 1-based position in the list.

**Validates: Requirements 4.7**

### Property 12: Record fields follow Schema order

For any Schema with any field ordering, every generated record's own keys SHALL appear in the same order as the Schema's field order.

**Validates: Requirements 4.9**

### Property 13: Invalid slugs are always rejected

For any string that does not match `^[a-z0-9]+(-[a-z0-9]+)*$` or exceeds 40 characters, the Validator SHALL reject it with 400 `BAD_REQUEST`.

**Validates: Requirements 5.1**

### Property 14: Invalid field names are always rejected

For any field name string that does not match `^[A-Za-z_][A-Za-z0-9_]{0,39}$`, the Validator SHALL reject the Schema with 400 `BAD_REQUEST`.

**Validates: Requirements 5.2**

### Property 15: Reserved field names are always rejected

For any Schema containing `__proto__`, `constructor`, or `prototype` as a field name, the Validator SHALL reject it with 400 `BAD_REQUEST`, even though these names match the general field-name regex.

**Validates: Requirements 5.3**

### Property 16: Malformed Schema shape is always rejected

For any value that is not a non-empty JSON object, or that has more than 20 fields, the Validator SHALL reject it with 400 `BAD_REQUEST`.

**Validates: Requirements 5.4**

### Property 17: Unknown Field_Types are always rejected with guidance

For any Schema field whose type string is not one of the 26 canonical Field_Types, the Validator SHALL reject it with 400 `BAD_REQUEST` and SHALL include the full list of allowed Field_Types in `details`.

**Validates: Requirements 5.5**

### Property 18: `recordCount` range is enforced

For any value for `recordCount`, the Validator SHALL accept it if and only if it is an integer from 1 to 50.

**Validates: Requirements 5.6**

### Property 19: Chaos setting ranges are enforced

For any values for `delayMs`, `errorRate`, and `missingFieldRate`, the Validator SHALL accept each if and only if it is an integer within its documented range (0-3000 for `delayMs`, 0-100 for the two rates).

**Validates: Requirements 5.7**

### Property 20: `name` length is enforced

For any value for `name`, the Validator SHALL accept it if and only if it is non-empty and at most 80 characters.

**Validates: Requirements 5.8**

### Property 21: Auto-generated slugs are always valid

For any `name` string, the slug generated from it when `slug` is omitted SHALL match `^[a-z0-9]+(-[a-z0-9]+)*$` and be at most 40 characters.

**Validates: Requirements 6.5**

### Property 22: Partial PATCH updates only the provided fields

For any existing Endpoint and any partial patch containing any subset of `name`, `schema`, `recordCount`, and partial `chaos`, the fields not present in the patch SHALL remain unchanged on the resulting Endpoint, the provided fields SHALL be updated to the given values, and `updatedAt` SHALL advance.

**Validates: Requirements 6.8**

### Property 23: Returned record count follows the `count` parameter

For any existing Endpoint and any requested `count` value, the Mock_API SHALL return `min(count, 50)` records when `count` is a positive integer, SHALL return `recordCount` records when `count` is omitted, and SHALL respond 400 when `count` is present but not a positive integer.

**Validates: Requirements 8.2, 8.3, 8.4**

### Property 24: Single-record lookup matches the collection

For any existing Endpoint and any id from 1 to `recordCount`, the record returned by the single-record route SHALL equal the record at that position in the stable (non-fresh) collection.

**Validates: Requirements 8.6**

### Property 25: Out-of-range or non-integer ids are rejected

For any requested `:id` that is not an integer from 1 to the Endpoint's `recordCount`, the Mock_API SHALL respond 404.

**Validates: Requirements 8.7**

### Property 26: Unknown slugs are always 404

For any slug with no matching Endpoint in the Repo, every Mock_API route for that slug SHALL respond 404 with a JSON error body.

**Validates: Requirements 8.8**

### Property 27: Mock responses always carry required headers

For any existing Endpoint and any chaos outcome, the Mock_API response SHALL include `Access-Control-Allow-Origin: *`, a well-formed `X-Ghost-Chaos` tag string, and a numeric `X-Ghost-Latency` value, with both custom headers exposed via CORS.

**Validates: Requirements 8.9, 8.10**

### Property 28: Configured delay is always honored

For any Endpoint with a given `delayMs`, the Chaos_Engine SHALL wait at least `delayMs` milliseconds before the Mock_API responds.

**Validates: Requirements 9.2**

### Property 29: Error roll fires exactly when the draw is within the configured rate

For any `errorRate` from 0 to 100 and any RNG draw value, the Chaos_Engine SHALL produce a Simulated_Error if and only if the draw falls below `errorRate / 100`, and when it fires, the error's status SHALL be one of 500, 502, 503, or 429 with a body of the form `{ "error": { "code", "message", "simulated": true } }`. In particular this guarantees `errorRate = 100` always errors and `errorRate = 0` never errors.

**Validates: Requirements 9.3, 9.4, 9.5, 9.6**

### Property 30: Field removal matches the configured rate, except `id` fields

For any records, Schema, `missingFieldRate`, and RNG draws, the Chaos_Engine SHALL remove a given non-`id` field if and only if its draw falls below `missingFieldRate / 100`, SHALL never remove a field whose Schema type is `id` regardless of the rate (including 100), and at `missingFieldRate = 100` every remaining field SHALL be of type `id`.

**Validates: Requirements 9.7, 9.8, 9.9**

### Property 31: Chaos tag formatting is correct for every combination

For any combination of applied delay, simulated-error status, and missing-field count (including none applied), `buildChaosTags` SHALL produce `"none"` when nothing was applied, and otherwise a comma-separated string containing exactly the tags `delay=<ms>ms`, `error=<status>`, and `missing=<count>` for the effects that were actually applied.

**Validates: Requirements 9.10**

### Property 32: Logged entries reflect the actual request and outcome

For any completed Mock_API request, the Log_Entry created SHALL have the requested slug, a path including the query string, the status actually sent to the caller, a non-negative `latencyMs`, and Chaos_Tags matching the chaos actually applied to that response.

**Validates: Requirements 10.1**

## Error Handling

All expected failures are modeled as `HttpError(status, code, message, details?)` thrown from route handlers or the functions they call, and every async route handler is wrapped in `asyncHandler` so Express 4 (which does not catch rejected promises) still routes the error to the single error-handling middleware mounted last in `app.js`.

| Condition | Status | Code | Notes |
|---|---|---|---|
| Malformed request body | 400 | `INVALID_JSON` | Caught via a dedicated body-parser error check right after `express.json()` throws a `SyntaxError` |
| Validation failure (slug, name, schema, field name, recordCount, chaos ranges) | 400 | `BAD_REQUEST` | `details` populated for schema/type errors per Req 5.5 |
| Unknown slug on a Management_API or Mock_API route | 404 | `NOT_FOUND` | Mock_API uses a raw JSON body, not the `{ error }` envelope, since it mimics a third-party API |
| Mock_API id out of range | 404 | `NOT_FOUND` | Raw JSON body |
| Duplicate slug on create | 409 | `CONFLICT` | Repo signals this; route translates |
| 200 endpoints already exist | 429 | `GRAVEYARD_FULL` | Checked before validation of the new endpoint to fail fast |
| Rate limit exceeded | 429 | `RATE_LIMITED` | From `express-rate-limit`, custom handler to match the error envelope |
| Mock_API simulated chaos error | 500/502/503/429 | `POSSESSED` / `SPIRIT_INTERCEPTED` / `GHOSTED` / `TOO_MANY_SPIRITS` | Body includes `"simulated": true"`; not routed through the generic error middleware since it's a deliberate Mock_API response, not an exception |
| Unmatched `/api/*` route | 404 | `NOT_FOUND` | Catch-all mounted after all `/api` routers |
| Any other thrown error | 500 | `INTERNAL_ERROR` | Error middleware logs the real error server-side (`console.error`) and responds with a generic message, never a stack trace or connection string |
| `insertLog` rejects after response sent | n/a | n/a | Caught and logged server-side only; the already-sent Mock_API response is never affected |

The error middleware signature is `(err, req, res, next)`, checks `err instanceof HttpError` first, and otherwise falls back to the generic 500 case. Because Mock_API and Management_API use different body shapes for errors, the middleware checks `req.path.startsWith('/api/mock')` to choose the raw-JSON-error shape vs. the `{ error: {...} }` envelope.

## Testing Strategy

**Unit tests** (`server/tests/`, run with `node:test` against `createApp({ repo: memoryRepo })` using global `fetch` and `app.listen(0)`, per Req 13.1) cover:

- Specific examples and wiring: health check shape, field-types list contents, 201 + body on create, slug auto-generation for a couple of concrete names, defaults applied when `recordCount`/`chaos` omitted, 204 on delete, preview ignoring chaos and not logging, seed data presence and content, static client / SPA fallback, `/api` 404 fallback, rate-limit triggering (with a lowered test limit), `INVALID_JSON` on a malformed body, graveyard-full at the 200-endpoint boundary.
- Edge cases flagged in prework as not cleanly universal: `fresh=true` producing output that differs from the seeded path; response is sent before `insertLog` resolves (using a repo whose `insertLog` is artificially slow or rejecting, asserting the HTTP response already completed); a schema value containing code-like strings (e.g. `"require('fs')"` as a field name's *value*, not executed) still only ever flows through as plain data; reserved-field-name rejection as explicit named cases layered on top of Property 15.
- Integration-style checks for things that are infrastructure or configuration rather than input-varying logic: Postgres schema application and CHECK constraints (run only when a test `DATABASE_URL` is available), rate limiter wiring, static-file serving paths.

**Property tests** use [fast-check](https://fast-check.dev/) (the standard property-based testing library for JavaScript/Node) run inside `node:test`. `fast-check` is added to `devDependencies` of the root `package.json` only (never `dependencies`). Pure-function properties use `numRuns: 100` (`fc.assert(fc.property(...), { numRuns: 100 })`). Because a hook runs `npm test` on every save, the whole run must finish in a few seconds, so the following speed rules apply:

- Properties that need HTTP, app creation, or the delay chaos use fewer runs (`numRuns: 20` to `25`), and each test file creates one app/server (`createApp` + `app.listen(0)`) in a `before` hook and reuses it for all its properties, closing it in `after`.
- Chaos delay tests use small fixed or generated delays of 50-100 ms (for example `fc.integer({ min: 50, max: 100 })`) and never fully random delays up to 3000 ms. Range validation of `delayMs` is tested on the pure Validator, which does not sleep.
- Postgres tests are skipped (`{ skip: !process.env.TEST_DATABASE_URL }`) when no test `DATABASE_URL` is set, so the default `npm test` needs no database.

Each test file tags its test with a comment referencing the design property, e.g.:

```js
// Feature: ghost-api-backend, Property 10: first-N-prefix property of seeded generation
test('generateRecords prefix property', () => {
  fc.assert(fc.property(fc.string(), fc.nat({ max: 40 }), fc.nat({ max: 10 }), (slug, n, extra) => {
    const m = n + extra;
    const full = generateRecords(schema, m, { slug, fresh: false });
    const prefix = generateRecords(schema, n, { slug, fresh: false });
    assert.deepStrictEqual(full.slice(0, n), prefix);
  }), { numRuns: 100 });
});
```

Each of the 32 Correctness Properties above is implemented as exactly one `fast-check` property test. Properties over pure functions (`generateRecords`, `validate*`, `rollError`, `applyFieldRemoval`, `buildChaosTags`) are tested directly against the function with generated inputs and, where the function depends on randomness, an injectable RNG (`fc.float({ min: 0, max: 1 })` supplying the draw) so the test is deterministic given the generated draw value. Properties over Repo behavior (listing, log retention, cascade delete) run against `repo/memory.js` directly, generating random sequences of create/update/delete/log operations with `fc.array`/`fc.record`. Properties over HTTP behavior (status codes, headers, 404s) run through `fetch` against the running test app, with generated inputs for the varying part (count, id, slug strings, chaos values) and fixed setup for the rest.

**Test file organization** (all discovered by the plain `node --test` root `test` script per Req 13.11 and tech.md):

- `server/tests/generator.test.js` — Properties 7, 8, 9, 10, 11, 12 (Req 13.2, 13.3)
- `server/tests/validate.test.js` — Properties 13-21
- `server/tests/repo-memory.test.js` — Properties 1-6
- `server/tests/mock-routes.test.js` — Properties 23-27 + CORS/count-cap examples (Req 13.4-13.7)
- `server/tests/chaos.test.js` — Properties 28-31 + delay/error-rate examples (Req 13.9, 13.10)
- `server/tests/endpoints-routes.test.js` — Management API CRUD examples, 409/400/429 cases (Req 13.4, 13.8)
- `server/tests/logs.test.js` — Property 32 + log clearing/recording examples (Req 13.10)
- `server/tests/app.test.js` — static client fallback, `/api` 404 fallback, rate limiting

This split keeps each file focused on one component, matching `server/lib/`, `server/repo/` and `server/routes/` boundaries, and keeps the first implementable vertical slice (`lib/generator.js` + `repo/memory.js` + `routes/mock.js`) independently testable before `lib/chaos.js`, `lib/validate.js`, `routes/endpoints.js`, `routes/logs.js`, or `repo/postgres.js` exist.
