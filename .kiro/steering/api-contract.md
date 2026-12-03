---
inclusion: always
---

# API contract (source of truth for the frontend)

Base: same origin. In dev, Vite proxies `/api` to http://localhost:3001.

## Types
Endpoint:
```json
{
  "id": 1,
  "slug": "users",
  "name": "Users",
  "schema": { "id": "id", "name": "name", "email": "email" },
  "recordCount": 10,
  "chaos": { "delayMs": 0, "errorRate": 0, "missingFieldRate": 0 },
  "createdAt": "ISO date",
  "updatedAt": "ISO date",
  "mockUrl": "https://host/api/mock/users"
}
```

Log entry:
```json
{ "id": 12, "slug": "users", "path": "/api/mock/users?count=5", "status": 200, "latencyMs": 3, "chaos": "delay=1200ms, missing=4", "createdAt": "ISO date" }
```
`chaos` is `"none"` or comma-separated tags: `delay=<ms>ms`, `error=<status>`, `missing=<count>`.

Field types (from `GET /api/field-types`): id, uuid, string, number, boolean, name, firstName, lastName, username, email, phone, avatar, image, url, address, city, country, company, jobTitle, product, price, rating, date, sentence, paragraph, color. Type names are case-insensitive on input.

Limits: max 50 records, max 20 fields, field names `^[A-Za-z_][A-Za-z0-9_]{0,39}$`, slug `^[a-z0-9]+(-[a-z0-9]+)*$` (max 40), delay 0-3000 ms, rates 0-100 (integers), max 200 endpoints.

## Management API (responses wrapped in `{ data }`, errors in `{ error: { code, message, details? } }`)
| Method | Path | Body / query | Success |
|---|---|---|---|
| GET | /api/health | | `{ ok, storage }` |
| GET | /api/field-types | | `[{ type, example }]` |
| GET | /api/endpoints | | `Endpoint[]` (newest first) |
| POST | /api/endpoints | `{ name, slug?, schema, recordCount?, chaos? }` (slug auto-generated from name) | 201 `Endpoint` |
| GET | /api/endpoints/:slug | | `Endpoint` |
| PATCH | /api/endpoints/:slug | any of `{ name, schema, recordCount, chaos: { delayMs?, errorRate?, missingFieldRate? } }` | `Endpoint` |
| DELETE | /api/endpoints/:slug | | 204, no body |
| GET | /api/endpoints/:slug/preview | | stable records, no chaos, not logged |
| GET | /api/logs | `?slug=&limit=` (default 50, max 200) | `LogEntry[]` newest first |
| DELETE | /api/logs | `?slug=` (omit to clear all) | `{ deleted }` |

Error codes: BAD_REQUEST (400), INVALID_JSON (400), NOT_FOUND (404), CONFLICT (409, duplicate slug), GRAVEYARD_FULL (429), RATE_LIMITED (429), INTERNAL_ERROR (500).

## Mock API (raw JSON, CORS `*`, what user apps call)
| Method | Path | Notes |
|---|---|---|
| GET | /api/mock/:slug | Array of records. `?count=N` (1-50, capped), `?fresh=true` for new random data |
| GET | /api/mock/:slug/:id | Single record, id 1..recordCount (matches the collection) |

Response headers: `X-Ghost-Chaos` (applied chaos tags or `none`), `X-Ghost-Latency` (ms). Both are exposed via CORS.
Simulated errors: status 500/502/503/429 with body `{ "error": { "code", "message", "simulated": true } }`. Missing-field chaos never removes fields of type `id`.
