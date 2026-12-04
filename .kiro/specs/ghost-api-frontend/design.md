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

## Polish pass

This section adds Requirements 16 to 20 to the existing Dashboard. No Backend change. Existing components are extended; two new components, one new hook-level data change and two new helpers are added.

### New and changed files

```
client/src/
├── lib/
│   ├── records.js          (+ records.test.js)   isImageUrl, toRecordList, cardFields
│   └── storage.js          (+ storage.test.js)   safeGet, safeSet
├── hooks/useStorm.js       # richer per-request result
└── components/
    ├── ResponseViewer.jsx  # status pill, ms, chips, View_Toggle, JSON or Cards or error
    ├── RecordCards.jsx     # Record_Card grid, vanished placeholders, cap
    ├── HowItWorks.jsx      # strip with dismiss
    ├── StormStrip.jsx      # squares become buttons
    ├── TryTab.jsx          # uses ResponseViewer, selection state, Fresh_Tooltip
    └── MainPanel.jsx       # renders HowItWorks above Tabs
```

`ResponseViewer`, `RecordCards` and `HowItWorks` are new, one per file. `index.css` gets new classes only (`.howto*`, `.seg*`, `.cards*`, `.rcard*`, `.tip*`, `.storm-square--selected`), using existing tokens.

### Storm inspection (Requirement 16)

`useStorm` result shape becomes:

```js
{ ok, status, ms, tags, delayed, removed, body, error }
// body: parsed JSON, or the response text when JSON.parse fails; null on network failure
// error: err.message on network failure, otherwise null
```

The body is read with `res.text()` (already awaited today) and parsed with the same try/catch the Try_Tab uses. `summary` is unchanged. Memory is bounded: 20 results of at most 50 records.

`TryTab` holds `manual` (the last Summon response, or null) and `selected` (index or null). The response shown is derived, not stored twice:

```js
const lastStorm = storm.results[storm.results.length - 1] ?? null;
const shown = selected != null ? storm.results[selected]
            : stormTouched ? lastStorm        // storm ran after the last Summon
            : manual;
```

- `stormTouched` is set when a storm starts and cleared by Summon, so the most recent action wins. A manual Summon sets `manual`, sets `selected = null` and clears `stormTouched`, so the viewer shows the Summon result.
- Starting a storm sets `selected = null`; the viewer follows the latest completed request live while it runs, and keeps the last completed one after done or cancelled.
- When `url` changes, `useStorm` resets its results; `TryTab` also resets `selected` and `stormTouched` in an effect keyed on `url`.
- The empty "Nothing summoned yet" state shows only when `shown` is null and nothing is loading. A cancelled storm with zero completed requests falls back to `manual` or the empty state.

A Storm_Result and a Summon response are normalised to one shape for `ResponseViewer`: `{ ok, status, statusText, ms, chaosHeader, body, error }` (`tags` maps to `chaosHeader`; `'none'` for the network failure case is not shown, as today).

`StormStrip` props gain `selected` and `onSelect(index)`. Each square is `<button type="button" className="storm-square ..." aria-pressed={selected === i} aria-label={describe(...)} onClick>`; Enter and Space work natively. Empty squares are `disabled`. The selected square gets `.storm-square--selected` (2 px purple ring plus outer glow, using `--focus-ring`-style tokens, not colour alone: the ring is wider than the delayed border). The `<li>` wrapper stays so the list semantics remain; the button is its child.

### Response_Viewer and view toggle (Requirement 18)

```jsx
<ResponseViewer response={shown} schema={endpoint.schema} view={view} onViewChange={setView} />
```

- `view` state lives in `TryTab` (`useState('json')`), so it persists for the session while the tab is mounted and across Summon, storm squares and storm results.
- The View_Toggle is two buttons in a `div role="group" aria-label="Response view"` with `aria-pressed`; "JSON" is pressed by default. (Buttons with `aria-pressed` are used rather than `radiogroup`, which would need roving arrow-key handling.)
- Cards are shown only when `view === 'cards'`, `response.ok`, no network `error`, and `toRecordList(body).length > 0`. Otherwise the JSON or error view is rendered, the toggle stays visible, and a short muted note "Cards need a successful object or array response" appears next to it.
- `RecordCards` renders `toRecordList(body).slice(0, 50)` in a CSS grid (`repeat(auto-fill, minmax(220px, 1fr))`) and a note "N more records hidden (showing 50)" when the array is longer. Each card iterates `cardFields(record, schema)`:
  - `kind: 'image'` renders `<img src loading="lazy" alt={`${key} of record ${n}`} />` in a fixed-height box with `object-fit: cover`, and `onError` swaps in a small "image failed" text so a dead URL does not leave an empty box.
  - `kind: 'value'` renders `<div class="rcard__row"><span class="rcard__label">key</span><span class="rcard__value mono">text</span></div>`, where `text` is the string itself, `String(value)` for scalars, or `JSON.stringify(value)` for objects and arrays. `.rcard__value` uses `overflow: hidden; text-overflow: ellipsis; white-space: nowrap` and a `title` attribute with the full text.
  - `kind: 'vanished'` renders a row with the label, faded text "👻 vanished", `opacity: .55` and a dashed border. The emoji is `aria-hidden`; the visible text "vanished" stays readable by screen readers.
- Image `src` values are only rendered when they pass `isImageUrl` or have schema type `avatar`/`image` and begin with `http://` or `https://`; other strings are rendered as text. React sets `src` as an attribute, so no `javascript:` URL is ever used.

### Records helper (`lib/records.js`)

```js
export function isImageUrl(value) // boolean
export function toRecordList(body) // object[]
export function cardFields(record, schema) // [{ key, type, value, kind }]
```

- `isImageUrl`: returns false unless `typeof value === 'string'`. Parse with `new URL(value)` in try/catch; protocol must be `http:` or `https:`. True if `pathname` (lower-cased) matches `/\.(png|jpe?g|gif|webp|svg)$/`, or `hostname` is `picsum.photos`, `loremflickr.com` or `avatars.githubusercontent.com`, or the hostname is `cdn.jsdelivr.net` and `pathname` starts with `/gh/faker-js`.
- `toRecordList`: array gives its plain-object elements (`v !== null && typeof v === 'object' && !Array.isArray(v)`); plain object gives `[body]`; anything else gives `[]`.
- `cardFields`: `schemaKeys = Object.keys(schema ?? {})`; for each, `type = schema[key]` and `kind = 'vanished'` when `!Object.hasOwn(record, key)`. Otherwise `kind = 'image'` when the value is a string and either `isImageUrl(value)` or (`type` is `avatar` or `image` and the value starts with `http://` or `https://`), else `'value'`. Extra record keys follow with `type: null`. Vanished entries carry `value: undefined`. Type names are compared lower-cased because the Backend accepts them case-insensitively.

### Storage helper (`lib/storage.js`)

```js
export function safeGet(key, storage = defaultStorage()) // string|null
export function safeSet(key, value, storage = defaultStorage()) // boolean
```

`defaultStorage()` returns `globalThis.localStorage` inside try/catch (access itself can throw in privacy modes) and `null` when missing, so the module also loads under `node --test` where no `localStorage` exists. Every call is wrapped in try/catch.

### How it works strip (Requirement 17)

`HowItWorks` is rendered by `MainPanel` directly above `<Tabs>`, only when an endpoint is selected. State: `useState(() => safeGet(KEY) !== '1')` for visible, where `KEY = 'ghost-api:howItWorksDismissed'`. Dismiss sets state false and calls `safeSet(KEY, '1')`; when storage fails the state alone hides it for the session. Markup: a `section.howto` with `aria-label="How it works"`, an `ol` of three `li` steps with `ArrowRight` icons (`aria-hidden`) between them, and a `button` with `aria-label="Dismiss how it works"` and the `X` icon. CSS: `display: flex; align-items: center; gap: 12px; flex-wrap: wrap`, `.card`-like surface, 13 px text, steps `white-space: nowrap` only above 1200 px so the row fits at 1280 px with the 280 px sidebar and wraps below that. The strip holds its state in `MainPanel`'s child, which stays mounted across tab switches because it sits outside the keyed tab panel.

### Fresh tooltip (Requirement 19)

The existing `label.toggle` in `TryTab` is wrapped in `span.tip-wrap` (position: relative) with a sibling `span#try-fresh-tip.tip[role="tooltip"]`. The checkbox gets `aria-describedby="try-fresh-tip"`. The tooltip is always in the DOM (so `aria-describedby` resolves) and shown by CSS: `.tip-wrap:hover .tip, .tip-wrap:focus-within .tip { opacity: 1; transform: translateY(0); visibility: visible }`. Hidden state uses `opacity: 0; visibility: hidden`, so it is not announced twice. Escape: a `keydown` handler on `.tip-wrap` sets `tipDismissed` state, which adds `.tip--dismissed` (forces hidden) until the next `mouseleave` or `blur`. Transition is opacity and transform only, removed in the `prefers-reduced-motion: reduce` block. The tooltip is placed above the toggle and clamped with `max-width: 280px` so it stays inside the panel.

### Polish-pass tests

`records.test.js` and `storage.test.js` use `node:test` and `node:assert/strict`. They cover: image URLs by extension and case, query strings, known hosts, `cdn.jsdelivr.net` with and without `/gh/faker-js`, non-http protocols, non-strings; `toRecordList` for array, mixed array, object, null, string; `cardFields` ordering, vanished, image by schema type, extras after schema fields, null schema; `safeGet`/`safeSet` with a working fake storage, a throwing storage, `null` and `undefined` storage under `node --test` (no global `localStorage`). Components stay unverified by unit tests and are covered by the final headless-browser drive.

## First-visit polish

This section adds Requirements 21 to 28. No Backend change; the image-URL generator fix belongs to the backend spec. The only new dependency is `driver.js` (current npm version 1.14.0, added as `"driver.js": "^1.14.0"` in `client/package.json`; CSS import `driver.js/dist/driver.css`, JS import `import { driver } from 'driver.js'`). Tailwind rules in tech.md do not apply, as for the rest of this spec.

### New and changed files

```
client/src/
├── lib/
│   ├── tour.js          (+ tour.test.js)          TOUR_STEPS, TOUR_SEEN_KEY, resolveSteps(findEl)
│   ├── descriptions.js  (+ descriptions.test.js)  describeEndpoint
│   ├── snippets.js      (+ snippets.test.js)      buildFetchSnippet, jsString
│   ├── templates.js     (+ templates.test.js)     TEMPLATES, templateRows
│   └── records.js       isHexColor added          (+ records.test.js cases)
├── hooks/useTour.js     # driver.js wrapper: start(), auto-start effect
└── components/
    ├── WelcomeCard.jsx  # replaces HowItWorks.jsx (file deleted)
    ├── UseItPanel.jsx   # collapsible snippets
    ├── Tooltip.jsx      # reusable tooltip
    ├── Header.jsx       # Tour_Replay_Button
    ├── Sidebar.jsx, EndpointRow.jsx, MainPanel.jsx, TryTab.jsx,
    ├── Tabs.jsx, CreateModal.jsx, SchemaBuilder.jsx, ChaosTab.jsx, RecordCards.jsx
```

`HowItWorks.jsx` is deleted and its CSS (`.howto*`) is replaced by `.welcome*`.

### Welcome card (Requirement 21)

`WelcomeCard` keeps `visible` state from `safeGet('ghost-api:welcomeDismissed') !== '1'` and dismisses with `safeSet`, exactly like the old strip. It is rendered by `MainPanel` above the endpoint header in every state (loading, empty, selected), so a first visitor sees it before an endpoint loads. The bold sentence is JSX (`<strong>`), not parsed markdown, so no markdown parser is needed. The three steps stay a compact `ol` in the existing `.howto` visual style, now inside the card under the two paragraphs. The card sits outside the keyed tab panel, so tab switches and endpoint changes do not remount it.

### Guided tour (Requirement 22)

`lib/tour.js` is pure:

```js
export const TOUR_SEEN_KEY = 'ghost-api:tourSeen';
export const TOUR_STEPS = [
  { id: 'sidebar',  selector: '[data-tour="sidebar"]',      text: 'These are your haunted APIs. Three demo ones are ready to try.' },
  { id: 'new',      selector: '[data-tour="new-endpoint"]', text: 'Summon your own: name it and pick the fields you need.' },
  { id: 'url',      selector: '[data-tour="url-bar"]',      text: 'Your live mock link. Use it in your app like a real API.' },
  { id: 'summon',   selector: '[data-tour="summon"]',       text: 'Call it once and see the data.' },
  { id: 'chaos',    selector: '[data-tour="tab-chaos"]',    text: 'Possess it: add delays, errors and vanishing fields.' },
  { id: 'storm',    selector: '[data-tour="haunt-storm"]',  text: 'Fire 20 requests and watch how your API misbehaves.' },
  { id: 'logs',     selector: '[data-tour="tab-logs"]',     text: 'Every call is recorded here.' },
];
export function resolveSteps(isPresent) // TOUR_STEPS.filter(s => isPresent(s.selector))
```

`resolveSteps` takes a predicate so the skip rule is testable without a DOM. The hook passes `(sel) => { const el = document.querySelector(sel); return !!el && el.getClientRects().length > 0; }`, which treats elements inside a `hidden` panel as missing.

`hooks/useTour.js` returns `{ start }` and takes `{ ready, tab, onNeedTryTab }`:
- `start()` builds the steps, maps them to driver.js `{ element, popover: { description } }` (title omitted; description set as text, never HTML), and calls `driver({ steps, animate: !reducedMotion, smoothScroll: !reducedMotion, showProgress: true, progressText: '{{current}} of {{total}}', showButtons: ['previous','next','close'], nextBtnText: 'Next', prevBtnText: 'Back', doneBtnText: 'Done', overlayColor: '#000', overlayOpacity: 0.7, stagePadding: 6, popoverClass: 'ghost-tour', onPopoverRender }).drive()`. `reducedMotion` is read from `matchMedia('(prefers-reduced-motion: reduce)')` at start.
- driver.js has no built-in "Skip" label for the close control, so `onPopoverRender` adds a visible `Skip` text button in the footer that calls `driverObj.destroy()`, and the built-in X (`close`) button keeps its own `aria-label="Close"`. If fewer than one step resolves, nothing starts.
- Auto-start: an effect runs once when `ready` (health alive, endpoints status `ready`, a selected endpoint, `tab === 'try'`) becomes true and a `startedRef` is false. It sets `startedRef`, checks `safeGet(TOUR_SEEN_KEY) !== '1'`, calls `safeSet(TOUR_SEEN_KEY, '1')` and starts on the next animation frame so layout exists. If storage is broken `safeGet` returns null, so the tour shows once per page load because of `startedRef`.
- Replay: the header button calls `replay()` in `App`, which asks `MainPanel` to select the Try tab and then starts the tour after two animation frames. To avoid lifting all tab state, `MainPanel` receives `tab`/`onTabChange` from `App` (controlled), and `App` calls `setTab('try')` then `requestAnimationFrame(() => requestAnimationFrame(tour.start))`.
- The driver instance is destroyed on unmount and before a new start.

Selectors use `data-tour` attributes: `Sidebar` root (`data-tour="sidebar"` on the `aside`), the New endpoint button, the URL bar `div`, Summon, Haunt Storm, and the Chaos and Logs tab buttons (`Tabs` accepts a `tourId` per tab and renders `data-tour={`tab-${id}`}`).

Theme: `index.css` overrides driver.js classes under `.driver-popover.ghost-tour` (surface `var(--surface-2)`, border `var(--border)`, radius `var(--radius)`, `box-shadow: var(--glow-purple)`, `font-family: var(--font-ui)`, text `var(--text)`; `.driver-popover-description` text colour; `.driver-popover-progress-text` muted; next/done button purple with dark text; prev and skip as ghost buttons; arrow colours via `border-*-color` set to the surface; the close X uses `var(--muted)` and `var(--text)` on hover). The overlay colour is set in JS from the token value. Focus rings on tour buttons use `var(--focus-ring)`. driver.js CSS is imported once in `main.jsx` before `index.css` so the overrides win on equal specificity.

### Sidebar descriptions (Requirement 23)

```js
// lib/descriptions.js
const DEMO = {
  users: 'Fake user profiles with avatars',
  products: 'Product catalog with prices and ratings',
  'haunted-posts': 'Blog posts with chaos already switched on',
};
export function describeEndpoint(endpoint) // demo map by slug, else 'id, name, email +2 more', else 'No fields yet'
```

The three demo texts match the schemas in `server/repo/seed.js` (users: id, name, email, avatar, jobTitle; products: id, name, price, rating, image; haunted-posts: title, author, body, createdAt with chaos 1200/25/20). A user-created endpoint that reuses a demo slug gets that text; acceptable because slugs are unique. `EndpointRow` renders `<strong class="endpoint-row__name">{name}</strong>`, `<code class="endpoint-row__slug">{slug}</code>`, the description line (ellipsis), and the meta line (field count, badge). The row `aria-label` becomes `"{name}, {slug}, {description}, N fields, chaos: ..."`. `Sidebar` renders `<p class="sidebar__note">Demo endpoints — try one, or create your own</p>` under the heading.

### Use it in your app (Requirement 24)

```js
// lib/snippets.js
export function jsString(s)        // JSON.stringify(s) with U+2028/2029 escaped; always a valid JS double-quoted literal
export function buildFetchSnippet(url) // multi-line async function text
```

Snippet shape:

```js
async function loadData() {
  try {
    const res = await fetch("URL");
    if (!res.ok) throw new Error(`Request failed: ${res.status}`);
    const data = await res.json();
    console.log(data);
  } catch (err) {
    console.error(err);
  }
}
loadData();
```

`jsString` uses `JSON.stringify`, which escapes quotes, backslashes and control characters; tests never execute the snippet (no eval), so they check that `JSON.parse(literal) === url` for hostile URLs and that the snippet contains the literal. `UseItPanel` props: `{ url }`. It uses a `<details className="useit">` with `<summary>Use it in your app</summary>`, so the closed default and keyboard toggling are native. Inside: a `role="tablist"` with "JavaScript fetch" and "curl" using the existing `Tabs` component, a `<pre className="useit__code mono">` with the snippet as a text child, and a "Copy" button (`aria-label="Copy JavaScript fetch snippet"` or `"Copy curl snippet"`) that reuses the clipboard-and-Toast logic of `TryTab`. The clipboard logic moves to a small shared function `copyText(text, what, toast)` in `TryTab` and is passed to the panel as `onCopy`. The error Toast text is "Copy failed". The panel is rendered between the URL bar and the controls.

### Create modal templates (Requirement 25)

```js
// lib/templates.js
export const TEMPLATES = [
  { id: 'blank',    label: 'Blank',      name: '',           fields: [{ name: '', type: 'string' }] },
  // fields are { name, type } pairs, shown here as name:type
  { id: 'users',    label: 'Users',      name: 'Users',      fields: [id:id, name:name, email:email, avatar:avatar, jobTitle:jobTitle] },
  { id: 'products', label: 'Products',   name: 'Products',   fields: [id:id, name:product, price:price, rating:rating, image:image, color:color] },
  { id: 'posts',    label: 'Blog posts', name: 'Blog posts', fields: [id:id, title:sentence, author:name, body:paragraph, createdAt:date] },
];
export function templateRows(template, makeKey) // [{ key, name, type }]
```

The Products template includes a `color` field so Requirement 26 is visible with the template. The Blank template's single empty row is the only template field with an empty name, and the unit test exempts only that template from the name-validity check. Tests assert, for every other template: each name passes `validateFieldName(name, names)`, each type is in the contract list `FIELD_TYPES` (declared in the test from api-contract.md), and names are unique.

`CreateModal` keeps `templateId` state (default `'blank'`). Choosing a template sets the name, replaces rows with `templateRows`, resets `touched`/`submitAttempted`, and, when `slugEdited` is false, sets the slug through `suggestSlug(name)`. Buttons live in `div role="group" aria-label="Start from"` with `aria-pressed`.

Validation timing: `SchemaBuilder` receives `showRequired` (`submitAttempted`) and each row keeps `touched` (set on name `onBlur`). `rowError(row)` returns `null` when `row.name === ''` and neither `touched` nor `showRequired`; otherwise it returns `validateFieldName(...)` unchanged. Submit stays disabled while the schema is invalid, as before; since a disabled button cannot record an attempt, the submit button instead uses `aria-disabled` plus a click handler: clicking it while invalid sets `submitAttempted` and focuses the first invalid input without calling the API. The record-count and slug rules keep their current live behaviour.

Unique template identity (Requirement 25.10 to 25.12): `templates.js` gains the pure helper `uniqueTemplateIdentity({ name, slug }, existingSlugs)` returning `{ name, slug }`. `existingSlugs` is an array or a `Set`. When `slug` is unused it returns the input unchanged. Otherwise it tries `my-<slug>` with name `My <Name>`, then `my-<slug>-2` with `My <Name> 2`, then `-3`, until unused. The base is trimmed (trailing hyphens removed) so the slug stays within 40 characters and passes `validateSlug`. `CreateModal` gets a new prop `existingSlugs` (from `endpoints` in `App`, via `useEndpoints`) and, in `applyTemplate`, passes `{ name: template.name, slug: suggestSlug(template.name) }` through the helper for every template except Blank. When the user has edited the slug, only the name is filled as before.

### Card swatch and id (Requirement 26)

`records.js` gains `isHexColor(value)`: `typeof value === 'string' && /^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(value)`. In `RecordCards`, a value row whose field `type` lower-cased is `color` and whose value passes `isHexColor` renders `<span class="rcard__swatch" style={{ background: value }} aria-hidden="true">` before the text; the value is only placed in `style` after the hex check, so no arbitrary CSS can be injected. The card header renders `#{hasScalarId ? record.id : index + 1}`; the separate `rcard__id` span is removed. `cardFields` output is filtered in `RecordCard` to drop fields with `type === 'id'` (case-insensitive) or `key === 'id'`, including the vanished case, without changing the `cardFields` contract tested in Requirement 20.

### Keep results across tabs (Requirement 27)

Decision: `MainPanel` renders `TryTab` always (keyed by `endpoint.slug`) inside a wrapper `div role="tabpanel" hidden={tab !== 'try'}`, and renders `ChaosTab` and `LogsTab` only while their tab is active. This keeps every piece of Try it state (response, storm, selection, view, count, fresh, Use it panel) without lifting state into a hook or a per-slug store, and keeps the existing abort-on-unmount behaviour for endpoint changes. Alternatives rejected: a per-slug state map in `MainPanel` needs the storm's `AbortController` to outlive the component, and cancelling the storm on tab switch would lose the result the user wants to keep.

Consequences handled in the design:
- A running storm continues while Chaos or Logs is shown; the storm's squares update off-screen and are visible on return.
- `LogsTab` stays mounted only while active, so `usePolling` still runs only while the Logs tab is shown (Requirement 11.3).
- Live regions (`role="status"`) inside the hidden panel are not announced while hidden, which is the desired behaviour.
- The tour's `getClientRects` visibility check treats hidden Try it controls as absent while another tab is shown.
- The tab panel `id` and `aria-labelledby` follow the active tab for Chaos and Logs; the Try it panel keeps `id="panel-panel-try"` and `aria-labelledby="panel-tab-try"` and is hidden otherwise. The existing fade-in class `tab-panel` is applied per panel.

### Tooltips (Requirement 28)

`Tooltip.jsx`:

```jsx
<Tooltip text="Send one GET request to this mock endpoint" placement="top" align="center">
  {(describedBy) => <button aria-describedby={describedBy} ...>Summon</button>}
</Tooltip>
```

It uses `useId()` for the tooltip id and a render-prop child so `aria-describedby` lands on the real control (a wrapper alone would not describe the button). The wrapper is `span.tip-wrap` (`position: relative; display: inline-flex`), the tooltip is `span.tip[role="tooltip"]` always in the DOM, hidden with `opacity: 0; visibility: hidden` and shown by `.tip-wrap:hover .tip, .tip-wrap:focus-within .tip`. Escape handling and `tipDismissed` are moved from `TryTab` into the component (state reset on `mouseleave` and `blur`). One line: `white-space: nowrap`.

Clipping at 1280 px: `align` is `start`, `center` or `end`. `center` sets `left: 50%; transform: translateX(-50%)`; `start` anchors `left: 0`; `end` anchors `right: 0`. Controls near the right edge of the Main_Panel (Haunt Storm, Copy as curl) use `align="end"`; the leftmost ones (Fresh data) use `align="start"`; Summon uses `center`. The header Tour_Replay_Button uses `placement="bottom"` and `align="end"` because the tooltip would otherwise open above the viewport. The longest text (Possess it, 62 characters at 12 px, about 380 px) fits in the 1000 px Main_Panel for every placement. The Chaos tab "Possess it" and "Exorcise" buttons use `start`.

Where used: Summon, Haunt Storm and Fresh data and Copy as curl in `TryTab` (the existing Fresh_Tooltip markup is replaced), Possess it and Exorcise in `ChaosTab`, and "Replay the tour" in `Header`. The tooltip transition is opacity and transform only, removed under `prefers-reduced-motion: reduce`.

### First-visit polish tests

Unit tests (`node:test`, `node:assert/strict`, no DOM):
- `tour.test.js`: seven steps, exact texts, exact order, every selector is `[data-tour="..."]`, unique ids, `resolveSteps` drops missing selectors and keeps order, the module source imports neither `driver.js` nor `react`.
- `descriptions.test.js`: three demo slugs, unknown with 1, 3, 4 and 5 fields (`"id, name, email +2 more"`), no schema, null endpoint.
- `snippets.test.js`: snippet contains `async function`, `try`, `catch`, `if (!res.ok) throw new Error(`, `res.json()`, `console.log`; the URL literal round-trips through `JSON.parse` for URLs containing `"`, `'`, backslash, newline and U+2028.
- `templates.test.js`: four templates in order with the exact labels; for non-Blank templates, names pass `validateFieldName`, types are in the contract list, names unique; `templateRows` yields unique keys.
- `records.test.js` (extended): `isHexColor` accepts `#fff`, `#FFF8`, `#a1b2c3`, `#a1b2c3d4`, rejects `red`, `#ggg`, ` #fff`, `#fffff`, numbers, null.

Components remain covered by the final headless-browser drive, which also checks that product images load (when the network is available).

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
