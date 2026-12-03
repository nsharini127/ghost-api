# Design Document: Ghost API Frontend

## Overview

The Dashboard is a Vite + React single-page app in `client/`. It consumes the existing Backend exactly as defined in `.kiro/steering/api-contract.md`; no endpoint is added or changed. Express already serves `client/dist` with an SPA fallback and Vite proxies `/api` to `:3001` in development, so the Dashboard needs no server changes except `render.yaml`.

### Stack decisions that override tech.md

The user's instructions for this spec take precedence over `.kiro/steering/tech.md` where they conflict:

| Topic | tech.md | This spec (wins) | Reason |
|---|---|---|---|
| Styling | Tailwind CSS v4 with `@tailwindcss/vite` | Plain CSS with CSS variables in `client/src/index.css`; no Tailwind | Full control of the haunted look, one less build dependency |
| Fonts | Not specified | Google Fonts: Creepster (logo only), Space Grotesk (UI), JetBrains Mono (JSON/code) | Brand and readability |
| Icons | `lucide-react` | `lucide-react` allowed, optional | Unchanged |
| State | No state libraries | Unchanged: React hooks only | Unchanged |

Unchanged from tech.md: JavaScript only, ES modules, function components one per file, hooks in `client/src/hooks/`, all management calls through `client/src/lib/api.js`, Playground calls `/api/mock/*` directly, every data view has loading, empty and error states, theme colours as CSS variables, subtle animations only.

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    App --> Hooks[hooks: useHealth, useEndpoints, useToasts, usePolling, useStorm, useFocusTrap]
    App --> Components
    Hooks --> Api[lib/api.js]
    Components --> Helpers[lib: chaosTags, validators, curl, jsonTokens]
    Components -->|fetch| Mock["/api/mock/*"]
  end
  Api -->|"fetch, unwraps {data}"| Mgmt["/api/* management"]
  Mgmt --- Express
  Mock --- Express
  Express -->|static| Dist[client/dist]
```

Data flow is one-directional. `App` owns the top-level state through hooks and passes data and callbacks down as props. There is no context except the toast dispatcher (`ToastContext`), which avoids passing `pushToast` through every level.

### State management

- `useHealth()`: `{ status: 'checking'|'alive'|'waking', coldStart }`. First check runs at mount; if no answer within 1500 ms, `coldStart` becomes true. Retries with backoff `min(1000 * 2^n, 5000)` until success, then polls every 30 s through `usePolling` (paused while hidden).
- `useEndpoints({ enabled })`: `{ endpoints, status: 'idle'|'loading'|'ready'|'error', error, selectedSlug, select, reload, add, update, remove }`. Loads when `enabled` (health is alive). Default selection: `users` if present, else first. `update(endpoint)` replaces the item (used after chaos PATCH so the Sidebar badge updates). `remove(slug)` calls the API, then reselects per Requirement 12.4.
- `useToasts()`: `{ toasts, push(kind, message), dismiss(id) }`; max 4, auto-dismiss 4000 ms (success/info) or 6000 ms (error). Exposed through `ToastContext`.
- `usePolling(fn, { intervalMs, enabled })`: calls `fn` immediately and then every `intervalMs` while `enabled` and `document.visibilityState === 'visible'`; on `visibilitychange` to visible it calls `fn` at once. Clears timers on cleanup. Used by Logs_Tab (3000 ms) and `useHealth` (30000 ms).
- `useStorm(url)`: `{ state: 'idle'|'running'|'done', results, summary, start, cancel }`. Uses one `AbortController`; sequential `await fetch` loop of 20; aborts on unmount or when `url` changes.
- `useFocusTrap(ref, { onEscape })`: traps Tab, handles Escape, focuses the first focusable element on open and restores focus to the previously focused element on close.
- Local component state (`useState`) holds form fields, slider values, Try it response, and active tab.

## Components and Interfaces

### File list

```
client/
├── index.html                 # fonts <link>, #root, module script
├── package.json               # react, react-dom, lucide-react; vite, @vitejs/plugin-react
├── vite.config.js             # react plugin, proxy /api -> :3001, build.outDir dist
└── src/
    ├── main.jsx
    ├── App.jsx
    ├── index.css              # tokens, reset, layout, all component styles, keyframes
    ├── lib/
    │   ├── api.js
    │   ├── chaosTags.js       (+ chaosTags.test.js)
    │   ├── validators.js      (+ validators.test.js)
    │   ├── curl.js            (+ curl.test.js)
    │   └── jsonTokens.js      (+ jsonTokens.test.js)
    ├── hooks/
    │   ├── useHealth.js
    │   ├── useEndpoints.js
    │   ├── useToasts.js
    │   ├── usePolling.js
    │   ├── useStorm.js
    │   └── useFocusTrap.js
    └── components/
        ├── Header.jsx
        ├── GhostIcon.jsx
        ├── HealthDot.jsx
        ├── ColdStartOverlay.jsx
        ├── Sidebar.jsx
        ├── EndpointRow.jsx
        ├── MainPanel.jsx
        ├── Tabs.jsx
        ├── TryTab.jsx
        ├── StormStrip.jsx
        ├── StormSummary.jsx
        ├── JsonViewer.jsx
        ├── ChaosChips.jsx
        ├── StatusPill.jsx
        ├── ChaosTab.jsx
        ├── Slider.jsx
        ├── LogsTab.jsx
        ├── CreateModal.jsx
        ├── SchemaBuilder.jsx
        ├── ConfirmDialog.jsx
        ├── Skeleton.jsx
        ├── EmptyState.jsx
        └── ToastRegion.jsx
```

Pure-helper tests sit next to their modules as `client/src/lib/*.test.js` and are found by the root `node --test`. They import only the sibling `.js` module and `node:test`/`node:assert`.

### Component tree

```mermaid
flowchart TD
  App --> ToastRegion
  App --> ColdStartOverlay
  App --> Header --> GhostIcon
  Header --> HealthDot
  App --> Sidebar --> EndpointRow
  Sidebar --> Skeleton
  Sidebar --> EmptyState
  App --> MainPanel --> Tabs
  MainPanel --> TryTab
  TryTab --> StatusPill
  TryTab --> ChaosChips
  TryTab --> JsonViewer
  TryTab --> StormStrip
  TryTab --> StormSummary
  MainPanel --> ChaosTab --> Slider
  MainPanel --> LogsTab
  LogsTab --> ChaosChips
  LogsTab --> Skeleton
  App --> CreateModal --> SchemaBuilder
  App --> ConfirmDialog
```

`App` renders `ConfirmDialog` for both endpoint deletion (state in `App`) and log clearing (state in `LogsTab`, which renders its own `ConfirmDialog`).

### api.js contract

```js
// client/src/lib/api.js
export class ApiError extends Error {
  constructor({ code, message, details, status }) // this.name = 'ApiError'
}
async function request(method, path, body) // fetch, JSON headers, unwraps { data }
export const api = {
  health:        () => request('GET', '/api/health'),                       // { ok, storage }
  fieldTypes:    () => request('GET', '/api/field-types'),                  // [{ type, example }]
  listEndpoints: () => request('GET', '/api/endpoints'),                    // Endpoint[]
  createEndpoint:(body) => request('POST', '/api/endpoints', body),         // Endpoint
  updateEndpoint:(slug, patch) => request('PATCH', `/api/endpoints/${enc(slug)}`, patch), // Endpoint
  deleteEndpoint:(slug) => request('DELETE', `/api/endpoints/${enc(slug)}`), // null (204)
  listLogs:      ({ slug, limit = 50 }) => request('GET', `/api/logs?slug=${enc(slug)}&limit=${limit}`),
  clearLogs:     ({ slug }) => request('DELETE', `/api/logs?slug=${enc(slug)}`), // { deleted }
};
```

Rules for `request`:
1. 204 resolves `null`.
2. Parse JSON; if the response is not ok, throw `ApiError` from `body.error` (`code`, `message`, `details`) with `status`.
3. If `fetch` rejects or JSON parsing fails, throw `ApiError({ code: 'NETWORK_ERROR', message: 'Cannot reach the ghost. Check your connection.', status: 0 })`.
4. Success resolves `body.data`.

`api.health` is called with a short per-call abort timeout supplied by `useHealth`; `request` accepts an optional `{ signal }`.

### Chaos-tag parser (`lib/chaosTags.js`)

```js
export function parseChaosTags(value) // -> [{ kind, label, value }]
```

Algorithm: if `value` is not a string, or trimmed is empty or `none`, return `[{ kind: 'none', label: 'none', value: null }]`. Otherwise split on `,`, trim each part, and match:
- `/^delay=(\d+)ms$/` -> `{ kind: 'delay', label: 'delay 1200ms', value: 1200 }`
- `/^error=(\d{3})$/` -> `{ kind: 'error', label: 'error 503', value: 503 }`
- `/^missing=(\d+)$/` -> `{ kind: 'missing', label: 'missing 4', value: 4 }`
- anything else is skipped. If no known tag remains, return the `none` item.

Chip colours: delay orange, error red, missing purple, none green. Storm helpers: a request is "delayed" if it has a `delay` item; `fieldsRemoved` is the sum of `missing` values.

### Other pure helpers

- `validators.js`: `SLUG_RE`, `FIELD_NAME_RE`, `RESERVED_FIELD_NAMES`, `validateSlug(s) -> string|null` (error message or null), `suggestSlug(name)` (same algorithm as the Backend `generateSlugFromName`: NFKD, strip diacritics, lowercase, non-alphanumerics to `-`, trim hyphens, cut to 40, trim trailing hyphens; returns `''` when empty so the form shows the required message), `validateFieldName(name, allNames)`, `validateRecordCount(n)`, `validateSchemaRows(rows)`.
- `curl.js`: `buildCurl(url) -> "curl 'URL'"` with `'` replaced by `'\''`. GET only.
- `jsonTokens.js`: `tokenizeJson(value) -> Token[]` where `Token = { kind: 'key'|'string'|'number'|'boolean'|'null'|'punct', text }` and `tokens.map(t => t.text).join('') === JSON.stringify(value, null, 2)`. `JsonViewer` renders the tree recursively with its own collapse state and uses the same colour classes; the tokenizer is used for leaf and key rendering (`tokenizeJson(leaf)`) and for the collapsed one-line preview so the logic is unit-testable without a DOM. Text is inserted as React children, which React escapes.

### Key component behaviour

- `ColdStartOverlay`: shown when `coldStart && status !== 'alive'`; fades out (opacity transition, 300 ms) and unmounts after alive.
- `TryTab` props: `{ endpoint }`. State: `count`, `fresh`, `response` (`{ status, ok, ms, chaosHeader, body, error }`), `loading`. URL is `buildMockUrl(endpoint.mockUrl, count, fresh)` (adds `?count=N` only when count differs from the endpoint's `recordCount`, `&fresh=true` when toggled). `Summon` measures `performance.now()` around `fetch`, reads `X-Ghost-Chaos` and falls back to `none`.
- `useStorm` per-request result: `{ ok, status, ms, delayed, removed }`. Summary: `successPct = round(ok / done * 100)`, `avgMs = round(sum ms / done)`, `fieldsRemoved = sum removed`.
- `ChaosTab` props: `{ endpoint, onSaved }`. Draft state initialised from `endpoint.chaos` and re-initialised when `endpoint.slug` changes or after save. `dirty` is a shallow comparison. Presets: possess `{3000,100,100}`, exorcise `{0,0,0}`.
- `LogsTab` props: `{ endpoint, active }`. `usePolling(load, { intervalMs: 3000, enabled: active })`. Since `MainPanel` mounts only the active tab, `active` is always true while mounted; unmounting on tab switch stops the polling.
- `CreateModal` props: `{ open, fieldTypes, onClose, onCreated }`. Rows have a stable client-side `key` for reordering. Submission builds `schema` as an object from rows in order.

### Design tokens (`index.css`)

```css
:root {
  --bg: #0b0a12;
  --surface: #15131f;
  --surface-2: #1c1929;
  --border: rgba(255, 255, 255, 0.08);
  --text: #ece9f5;
  --muted: #8b86a3;
  --green: #39ff88;   /* success, ghost, Alive */
  --purple: #a855f7;  /* primary, missing */
  --red: #ff4d6d;     /* errors */
  --orange: #ff9f1c;  /* delay */
  --amber: #ffb703;   /* Waking */
  --radius: 12px;
  --glow-purple: 0 0 0 1px rgba(168, 85, 247, .6), 0 0 18px rgba(168, 85, 247, .25);
  --glow-green: 0 0 14px rgba(57, 255, 136, .25);
  --focus-ring: 0 0 0 2px var(--bg), 0 0 0 4px var(--purple);
  --font-logo: 'Creepster', cursive;
  --font-ui: 'Space Grotesk', system-ui, sans-serif;
  --font-mono: 'JetBrains Mono', ui-monospace, monospace;
}
```

Contrast check: `#ece9f5` on `#0b0a12` and `#15131f` is above 14:1; `#8b86a3` on `#15131f` is about 5.1:1 (above 4.5:1). Accent text on dark surfaces (green, orange, red `#ff4d6d`, purple `#a855f7` at about 4.9:1 on `#15131f`) passes AA; filled buttons use dark text `#0b0a12` on purple/green and white text only on tokens that pass.

Motion: `fog` (30 s, background-position/opacity on a fixed pseudo-element), `bob` (4 s translateY on the header ghost), `shimmer` (skeleton, transform on a gradient layer), `pop` (storm square scale 0.6 to 1 plus opacity), `fade` (overlay, toast). All inside `@media (prefers-reduced-motion: no-preference)`, with a `reduce` block setting `animation: none; transition: none`.

Layout: CSS grid, `grid-template-columns: 280px 1fr`, header 64 px, panel max width fluid; min supported width 1280 px, sidebar collapses to a top list below 900 px (best effort, not required).

## Data Models

```js
// Endpoint (from API)
{ id, slug, name, schema: { [field]: type }, recordCount, chaos: { delayMs, errorRate, missingFieldRate }, createdAt, updatedAt, mockUrl }
// LogEntry
{ id, slug, path, status, latencyMs, chaos, createdAt }
// Create form row (client only)
{ key: string, name: string, type: string }
// Toast
{ id, kind: 'success'|'error'|'info', message }
// Try it response (client only)
{ ok, status, ms, chaosHeader, body, error }
// Storm result / summary
{ ok, status, ms, delayed, removed } / { successPct, avgMs, fieldsRemoved, completed }
```

## Error Handling

- Every Api_Client failure is an `ApiError`. Views display `error.message`; the Create_Modal also reads `error.code === 'CONFLICT'` (slug field message) and `error.details.allowedTypes` (listed inline).
- Initial endpoint list failure: error state in the Sidebar with Retry, plus an error Toast.
- Mutations (create, delete, chaos save): error Toast, UI state preserved.
- Log polling failures: inline notice, previous rows kept, no Toast per cycle.
- Try it/Storm network failures: counted as failed (status 0, red); simulated 500/502/503/429 are normal responses shown with their JSON body.
- Clipboard: `navigator.clipboard.writeText` failure falls back to an error Toast "Copy failed".
- Management `RATE_LIMITED` (429) is treated as an ordinary error with its message.

## Testing Strategy

Property-based testing is not used. The Dashboard is UI rendering and thin I/O wiring, which the project rules class as unsuitable for properties, and the helpers are small enough for example tests. The Correctness Properties section is therefore omitted.

- Unit tests (`node:test` + `node:assert`, ESM, no DOM, no extra dependencies), one file for all Pure_Helpers, or one per module in `client/src/lib/*.test.js`:
  - chaos-tag parser: `none`, empty, undefined, single and combined tags, unknown tags skipped.
  - slug validator and suggester: accept/reject cases, 40-character cap, diacritics, symbols-only name.
  - field-name validator: regex edge cases, reserved names, duplicates.
  - curl builder: plain URL, URL containing `'`.
  - JSON tokenizer: tokens joined equal `JSON.stringify(value, null, 2)` for nested objects, arrays, strings with quotes and escapes, numbers, booleans, null.
- Test files must not import JSX, React or Vite-only modules so the root `npm test` (`node --test`) continues to pass. `client/node_modules` is ignored by `node --test` discovery as `node_modules` directories are skipped.
- Build verification and smoke script (final task): `npm run build`, then start the Backend on a test port with empty `DATABASE_URL` and run a Node script with global `fetch` against it covering health, field types, create, mock with chaos headers, 20 sequential calls, PATCH chaos, logs list, clear, delete and `GET /` returning `index.html`.
- Manual UI review is the user's responsibility and is not a coding task.
