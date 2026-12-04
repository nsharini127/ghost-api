# Requirements Document

## Introduction

Ghost API is a mock REST backend for frontend developers. The Backend is a Node 20+ Express 4 application in `server/` that lets users create mock endpoints (name, schema, record count), serves seeded Faker data at `/api/mock/:slug`, injects configurable chaos (delay, simulated errors, missing fields), and logs every mock request. Storage is Postgres (Neon) when `DATABASE_URL` is set and an in-memory store otherwise. The routes, payloads, limits and error codes in `.kiro/steering/api-contract.md` are the source of truth. The Backend is JavaScript only, uses ES modules, and never executes anything derived from user input.

## Glossary

- **Backend**: The Express 4 application in `server/`, started by `server/index.js` and built by `createApp({ repo })` in `server/app.js`.
- **Repo**: The storage object exposing the async methods `countEndpoints`, `listEndpoints`, `getEndpointBySlug`, `createEndpoint`, `updateEndpoint`, `deleteEndpoint`, `insertLog`, `listLogs({ slug, limit })` and `clearLogs({ slug })`.
- **Postgres_Repo**: The Repo implementation in `server/repo/postgres.js` that uses a `pg` Pool.
- **Memory_Repo**: The Repo implementation in `server/repo/memory.js` that keeps data in process memory.
- **Endpoint**: A stored mock definition with id, slug, name, schema, recordCount, chaos, createdAt, updatedAt and mockUrl, as defined in api-contract.md.
- **Schema**: A JSON object mapping field names to Field_Type names. The Schema preserves field order.
- **Field_Type**: One of the 26 type names returned by `GET /api/field-types`: id, uuid, string, number, boolean, name, firstName, lastName, username, email, phone, avatar, image, url, address, city, country, company, jobTitle, product, price, rating, date, sentence, paragraph, color.
- **Chaos_Settings**: The triple `delayMs` (integer 0-3000), `errorRate` (integer 0-100) and `missingFieldRate` (integer 0-100) stored on an Endpoint.
- **Generator**: The module `server/lib/generator.js` that produces records from a Schema.
- **Chaos_Engine**: The module `server/lib/chaos.js` that applies delay, rolls simulated errors and removes fields.
- **Validator**: The module `server/lib/validate.js` that validates slugs, names, schemas, record counts and Chaos_Settings.
- **Management_API**: The routes under `/api` other than `/api/mock`, returning `{ "data": ... }` on success and `{ "error": { "code", "message", "details?" } }` on failure.
- **Mock_API**: The routes under `/api/mock`, returning raw JSON.
- **Simulated_Error**: A Mock_API error response with status 500, 502, 503 or 429 whose body contains `"simulated": true`.
- **Chaos_Tags**: The `chaos` string of a log entry and the `X-Ghost-Chaos` header value: `none` or the tags `delay=<ms>ms`, `error=<status>` and `missing=<count>` in that order, joined with `", "` (comma and space).
- **Log_Entry**: A stored record of one Mock_API request with id, slug, path, status, latencyMs, chaos and createdAt.
- **Seed_Data**: The three demo Endpoints Users, Products and Haunted Posts.
- **Static_Client**: The built dashboard in `client/dist`.

## Requirements

### Requirement 1: Project setup and configuration

**User Story:** As a developer, I want a standard project layout and scripts, so that I can run, test and deploy the Backend with known commands.

#### Acceptance Criteria

1. THE Backend SHALL provide a root `package.json` with `"type": "module"` and the scripts `dev`, `dev:client`, `test`, `build` and `start` as defined in tech.md.
2. THE Backend SHALL place its source files in the `server/` layout defined in structure.md: `index.js`, `app.js`, `config.js`, `db/schema.sql`, `lib/`, `repo/`, `routes/` and `tests/`.
3. WHEN the Backend starts, THE Backend SHALL load environment variables from a `.env` file through dotenv.
4. WHERE the `PORT` environment variable is unset, THE Backend SHALL listen on port 3001.
5. THE Backend SHALL export all limits (50 records, 20 fields, 200 endpoints, delay 0-3000 ms, rates 0-100, 500 retained logs, default and maximum log page sizes 50 and 200) from `server/config.js`.
6. THE Backend SHALL set `trust proxy` to 1 and limit JSON request bodies to 20 kb.
7. THE `createApp` function SHALL accept a Repo and return an Express app without listening on a port.
8. THE `server/index.js` file SHALL only load the environment, create the Repo, seed data, and start listening.

### Requirement 2: Repo selection and interface

**User Story:** As a developer, I want the same storage interface in Postgres and in memory, so that I can develop and test without a database.

#### Acceptance Criteria

1. WHERE `DATABASE_URL` is set, THE Backend SHALL create a Postgres_Repo using a `pg` Pool.
2. IF `DATABASE_URL` is unset, THEN THE Backend SHALL create a Memory_Repo and log a warning that data is not persisted.
3. THE Postgres_Repo and THE Memory_Repo SHALL each implement the async methods `countEndpoints`, `listEndpoints`, `getEndpointBySlug`, `createEndpoint`, `updateEndpoint`, `deleteEndpoint`, `insertLog`, `listLogs` and `clearLogs` with identical arguments, return shapes and error behavior.
4. THE Backend route files SHALL access storage only through the Repo and SHALL contain no SQL.
5. WHEN `createEndpoint` is called with a slug that already exists, THE Repo SHALL signal a duplicate-slug condition that the Backend converts into a 409 `CONFLICT` response.
6. WHEN `listEndpoints` is called, THE Repo SHALL return Endpoints ordered newest first.
7. WHEN `listLogs` is called, THE Repo SHALL return Log_Entries newest first, filtered by `slug` when provided, limited to `limit` entries.
8. WHEN `clearLogs` is called, THE Repo SHALL delete the Log_Entries of the given slug, or all Log_Entries when no slug is given, and return the number deleted.
9. WHEN `insertLog` is called, THE Repo SHALL retain only the 500 newest Log_Entries.
10. WHEN `deleteEndpoint` is called for an existing Endpoint, THE Repo SHALL also remove the Log_Entries of that Endpoint.

### Requirement 3: Postgres schema

**User Story:** As a developer, I want the database tables created automatically with integrity constraints, so that deployment needs no manual migration.

#### Acceptance Criteria

1. WHEN the Postgres_Repo starts, THE Postgres_Repo SHALL apply `server/db/schema.sql` using `CREATE TABLE IF NOT EXISTS` statements.
2. THE `endpoints` table SHALL contain a unique `slug`, `name`, a `schema` column of type `JSON`, `record_count`, `delay_ms`, `error_rate`, `missing_field_rate`, `created_at` and `updated_at`.
3. THE `endpoints` table SHALL enforce CHECK constraints `record_count` 1-50, `delay_ms` 0-3000, `error_rate` 0-100 and `missing_field_rate` 0-100.
4. THE `request_logs` table SHALL contain `id`, a nullable `endpoint_id` foreign key to `endpoints` with ON DELETE CASCADE, `slug`, `path`, `status`, `latency_ms`, a text `chaos` and `created_at`.
5. WHEN an Endpoint is read from the Postgres_Repo, THE Postgres_Repo SHALL return Schema fields in the same order in which they were stored.

### Requirement 4: Fake data generator

**User Story:** As a frontend developer, I want realistic and stable fake data, so that my screens look real and do not change on every reload.

#### Acceptance Criteria

1. THE Generator SHALL map every Field_Type to a Faker v9 function and produce a non-null value for each Field_Type.
2. THE Generator SHALL accept Field_Type names case-insensitively.
3. WHEN records are generated for an Endpoint without `fresh`, THE Generator SHALL derive the seed from the Endpoint slug.
4. WHEN two requests use the same slug, Schema and seed, THE Generator SHALL return identical records.
5. FOR ALL counts N and M with N less than M, THE Generator SHALL produce a first-N list equal to the first N records of the M-record list for the same slug and Schema.
6. WHEN `fresh=true` is requested, THE Generator SHALL use a random seed.
7. THE Generator SHALL set a field of type `id` to the record's 1-based position in the list.
8. THE Generator SHALL compute `date` values relative to a fixed reference date so that seeded output does not change across calendar days.
9. THE Generator SHALL emit record fields in Schema order.
10. THE Generator SHALL produce `image` values only as `https://picsum.photos/...` URLs derived from the seeded random source.

### Requirement 5: Input validation

**User Story:** As a developer, I want clear validation errors, so that I can correct a bad request quickly.

#### Acceptance Criteria

1. IF a slug does not match `^[a-z0-9]+(-[a-z0-9]+)*$` or exceeds 40 characters, THEN THE Validator SHALL reject the request with 400 `BAD_REQUEST`.
2. IF a field name does not match `^[A-Za-z_][A-Za-z0-9_]{0,39}$`, THEN THE Validator SHALL reject the request with 400 `BAD_REQUEST`.
3. IF a field name is `__proto__`, `constructor` or `prototype`, THEN THE Validator SHALL reject the request with 400 `BAD_REQUEST`.
4. IF a Schema is not a non-empty JSON object, or has more than 20 fields, THEN THE Validator SHALL reject the request with 400 `BAD_REQUEST`.
5. IF a Schema field has an unknown Field_Type, THEN THE Validator SHALL reject the request with 400 `BAD_REQUEST` and include the list of allowed Field_Types in `details`.
6. IF `recordCount` is not an integer from 1 to 50, THEN THE Validator SHALL reject the request with 400 `BAD_REQUEST`.
7. IF `delayMs` is not an integer from 0 to 3000, or `errorRate` or `missingFieldRate` is not an integer from 0 to 100, THEN THE Validator SHALL reject the request with 400 `BAD_REQUEST`.
8. IF `name` is missing, empty, or longer than 80 characters, THEN THE Validator SHALL reject the request with 400 `BAD_REQUEST`.
9. IF a request body is not valid JSON, THEN THE Backend SHALL respond with 400 `INVALID_JSON`.
10. WHEN a Schema is accepted, THE Validator SHALL store Field_Type names in canonical casing.

### Requirement 6: Management API endpoints

**User Story:** As a dashboard user, I want to create, view, change and delete endpoints, so that I can manage my mock backends.

#### Acceptance Criteria

1. WHEN `GET /api/health` is requested, THE Management_API SHALL respond with `{ "data": { "ok": true, "storage": "postgres" | "memory" } }`.
2. WHEN `GET /api/field-types` is requested, THE Management_API SHALL respond with `{ "data": [{ "type", "example" }] }` listing all 26 Field_Types.
3. WHEN `GET /api/endpoints` is requested, THE Management_API SHALL respond with all Endpoints newest first.
4. WHEN `POST /api/endpoints` receives a valid body, THE Management_API SHALL create the Endpoint and respond with 201 and the Endpoint.
5. WHERE `slug` is omitted from `POST /api/endpoints`, THE Management_API SHALL generate the slug from `name` as lowercase words joined by hyphens.
6. WHERE `recordCount` or `chaos` is omitted from `POST /api/endpoints`, THE Management_API SHALL apply the defaults defined in `server/config.js`.
7. WHEN `GET /api/endpoints/:slug` is requested for an existing slug, THE Management_API SHALL respond with the Endpoint including `mockUrl` built from the request origin.
8. WHEN `PATCH /api/endpoints/:slug` receives any of `name`, `schema`, `recordCount` or partial `chaos`, THE Management_API SHALL update only the provided values, refresh `updatedAt`, and respond with the Endpoint.
9. WHEN `DELETE /api/endpoints/:slug` is requested for an existing slug, THE Management_API SHALL respond with 204 and an empty body.
10. WHEN `GET /api/endpoints/:slug/preview` is requested, THE Management_API SHALL respond with the stable seeded records without applying Chaos_Settings and without creating a Log_Entry.
11. WHEN `GET /api/logs` is requested, THE Management_API SHALL respond with Log_Entries newest first, filtered by the `slug` query when given, with `limit` defaulting to 50 and capped at 200.
12. WHEN `DELETE /api/logs` is requested, THE Management_API SHALL clear the Log_Entries for the `slug` query when given or all Log_Entries otherwise, and respond with `{ "data": { "deleted": <count> } }`.
13. IF a requested slug does not exist in a Management_API route, THEN THE Management_API SHALL respond with 404 `NOT_FOUND`.
14. IF `POST /api/endpoints` supplies a slug that already exists, THEN THE Management_API SHALL respond with 409 `CONFLICT`.
15. IF 200 Endpoints already exist, THEN THE Management_API SHALL reject `POST /api/endpoints` with 429 `GRAVEYARD_FULL`.
16. IF an unexpected error occurs, THEN THE Backend SHALL respond with 500 `INTERNAL_ERROR` and a message that excludes stack traces and connection details.
17. THE Backend SHALL wrap every async handler so that thrown errors reach one error-handling middleware.

### Requirement 7: Rate limiting

**User Story:** As an operator, I want request limits, so that the hosted service stays available.

#### Acceptance Criteria

1. THE Backend SHALL limit each client IP address to 300 requests per minute on routes under `/api`.
2. IF a client exceeds the limit, THEN THE Backend SHALL respond with 429 `RATE_LIMITED` in the Management_API error format.

### Requirement 8: Mock API data and CORS

**User Story:** As a frontend developer, I want to call my mock URL from any origin like a real backend, so that I can build my app against it.

#### Acceptance Criteria

1. WHEN `GET /api/mock/:slug` is requested, THE Mock_API SHALL respond with 200 and a raw JSON array of records generated from the Endpoint Schema.
2. WHERE the `count` query parameter is a positive integer, THE Mock_API SHALL return that many records, capped at 50.
3. IF `count` is present and is not a positive integer, THEN THE Mock_API SHALL respond with 400 and a raw JSON error body.
4. WHERE `count` is omitted, THE Mock_API SHALL return `recordCount` records.
5. WHERE `fresh=true` is given, THE Mock_API SHALL return records generated with a random seed.
6. WHEN `GET /api/mock/:slug/:id` is requested with an id from 1 to `recordCount`, THE Mock_API SHALL respond with the record equal to the record at that position in the collection.
7. IF the `:id` is not an integer from 1 to `recordCount`, THEN THE Mock_API SHALL respond with 404 and a raw JSON error body.
8. IF the slug is unknown, THEN THE Mock_API SHALL respond with 404 and a spooky raw JSON error body.
9. THE Mock_API SHALL send `Access-Control-Allow-Origin: *` on every response and expose `X-Ghost-Chaos` and `X-Ghost-Latency` through `Access-Control-Expose-Headers`.
10. THE Mock_API SHALL send `X-Ghost-Chaos` with the Chaos_Tags applied and `X-Ghost-Latency` with the elapsed milliseconds on every response for an existing Endpoint.

### Requirement 9: Chaos engine

**User Story:** As a frontend developer, I want slow, failing and incomplete responses on demand, so that I can test how my app copes.

#### Acceptance Criteria

1. WHEN a Mock_API request for an existing Endpoint is received, THE Chaos_Engine SHALL apply the Chaos_Settings in this order: delay, error roll, record generation, field removal.
2. WHILE `delayMs` is greater than 0, THE Chaos_Engine SHALL wait `delayMs` milliseconds before responding.
3. WHEN the error roll succeeds with probability `errorRate` percent, THE Mock_API SHALL respond with a Simulated_Error whose status is one of 500 `POSSESSED`, 502 `SPIRIT_INTERCEPTED`, 503 `GHOSTED` or 429 `TOO_MANY_SPIRITS`.
4. THE Simulated_Error body SHALL have the form `{ "error": { "code", "message", "simulated": true } }` with a spooky message.
5. IF `errorRate` is 100, THEN THE Mock_API SHALL respond with a Simulated_Error on every request.
6. IF `errorRate` is 0, THEN THE Mock_API SHALL never respond with a Simulated_Error.
7. WHEN no error occurs, THE Chaos_Engine SHALL remove each non-`id` field of each record independently with probability `missingFieldRate` percent.
8. IF `missingFieldRate` is 100, THEN THE Chaos_Engine SHALL return records containing only fields of type `id`.
9. THE Chaos_Engine SHALL retain every field of type `id` regardless of `missingFieldRate`.
10. WHEN chaos is applied, THE Chaos_Engine SHALL produce Chaos_Tags from the tags `delay=<ms>ms`, `error=<status>` and `missing=<count>` for the effects applied, in that order, joined with `", "` (comma and space), and use `none` when no tag applies.
11. THE Chaos_Engine SHALL treat the Schema and Chaos_Settings as data only and SHALL NOT evaluate or execute any value derived from user input.

### Requirement 10: Request logging

**User Story:** As a developer, I want a history of mock requests, so that I can see what my app received.

#### Acceptance Criteria

1. WHEN a Mock_API request for an existing Endpoint completes, THE Backend SHALL record a Log_Entry with slug, path including query string, status, latencyMs and Chaos_Tags.
2. THE Backend SHALL send the Mock_API response before awaiting the result of `insertLog`.
3. IF `insertLog` fails, THEN THE Backend SHALL write the failure to the server log and leave the Mock_API response unchanged.
4. THE Backend SHALL create no Log_Entry for Management_API requests or preview requests.

### Requirement 11: Demo seed data

**User Story:** As a first-time user, I want example endpoints to exist, so that I can explore the product immediately.

#### Acceptance Criteria

1. WHEN the Backend starts and the Repo contains zero Endpoints, THE Backend SHALL create the three Seed_Data Endpoints Users, Products and Haunted Posts with `recordCount` 10, 12 and 8 respectively.
2. THE Seed_Data endpoint Haunted Posts SHALL use Chaos_Settings of `delayMs` 1200, `errorRate` 25 and `missingFieldRate` 20.
3. THE Seed_Data endpoints Users and Products SHALL use Chaos_Settings of 0, 0 and 0.
4. WHERE the `SEED_DEMO` environment variable is `false`, THE Backend SHALL skip creating Seed_Data.
5. WHEN the Repo contains one or more Endpoints, THE Backend SHALL leave existing Endpoints unchanged during startup.

### Requirement 12: Static client and fallbacks

**User Story:** As an operator, I want one service to serve the dashboard and the API, so that deployment is a single web service.

#### Acceptance Criteria

1. WHERE the `client/dist` directory exists, THE Backend SHALL serve its files statically from the same origin as the API.
2. WHERE the `client/dist` directory exists, THE Backend SHALL respond to GET requests for non-`/api` paths that match no file with `client/dist/index.html`.
3. WHEN a request under `/api` matches no route, THE Backend SHALL respond with 404 and a JSON error body with code `NOT_FOUND`.

### Requirement 13: Automated tests

**User Story:** As a developer, I want automated tests that run without a database, so that I can trust changes quickly.

#### Acceptance Criteria

1. THE Backend SHALL provide `node:test` suites in `server/tests/` that run against `createApp` with the Memory_Repo using global `fetch` and `app.listen(0)`.
2. THE test suites SHALL verify that every Field_Type generates a value.
3. THE test suites SHALL verify seeded stability and the first-N prefix property of the Generator.
4. THE test suites SHALL verify create then fetch of an Endpoint, and 204 on delete.
5. THE test suites SHALL verify the `Access-Control-Allow-Origin` header on Mock_API responses.
6. THE test suites SHALL verify the count cap at 50 and the 400 response for an invalid `count`.
7. THE test suites SHALL verify that a single record equals the matching record of the collection.
8. THE test suites SHALL verify 409 on duplicate slug, and 400 on invalid Schema and on invalid JSON.
9. THE test suites SHALL verify that `errorRate` 100 always returns a Simulated_Error and that `missingFieldRate` 100 keeps only `id` fields.
10. THE test suites SHALL verify that the configured delay is applied, that preview ignores chaos, and that logs are recorded and cleared.
11. THE `npm test` script SHALL run plain `node --test`, relying on Node's built-in test discovery.
