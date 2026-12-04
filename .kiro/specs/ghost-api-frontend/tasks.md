# Implementation Plan: Ghost API Frontend

## Overview

Build the React dashboard in `client/` bottom-up: scaffold, pure helpers with unit tests, API client and hooks, theme and shell, then each feature (sidebar and delete, create, try it, storm, chaos, logs), an accessibility and motion pass, and finally the deploy configuration, build and scripted smoke check. All routes and shapes come from `.kiro/steering/api-contract.md`. Stack overrides (plain CSS, no Tailwind) are recorded in design.md. Every task is required.

## Tasks

- [x] 1. Scaffold the Vite + React client
  - Create `client/package.json` (`"type": "module"`, scripts `dev`, `build`, `preview`; dependencies `react`, `react-dom`, `lucide-react`; devDependencies `vite`, `@vitejs/plugin-react`).
  - Create `client/vite.config.js` (react plugin, `server.proxy['/api'] = 'http://localhost:3001'`, `build.outDir = 'dist'`).
  - Create `client/index.html` with the Google Fonts links for Creepster, Space Grotesk and JetBrains Mono, `#root`, and the module script `/src/main.jsx`.
  - Create `client/src/main.jsx`, a placeholder `client/src/App.jsx` and an empty `client/src/index.css`; run `npm install --prefix client` and confirm `npm run build --prefix client` succeeds.
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.6, 1.7_

- [x] 2. Implement pure helpers and their unit tests
  - Create `client/src/lib/chaosTags.js` (`parseChaosTags`), `validators.js` (`SLUG_RE`, `FIELD_NAME_RE`, `RESERVED_FIELD_NAMES`, `validateSlug`, `suggestSlug`, `validateFieldName`, `validateRecordCount`, `validateSchemaRows`), `curl.js` (`buildCurl`) and `jsonTokens.js` (`tokenizeJson`) exactly as specified in design.md. No JSX, React or Vite imports.
  - Create `client/src/lib/chaosTags.test.js`, `validators.test.js`, `curl.test.js` and `jsonTokens.test.js` using `node:test` and `node:assert/strict` (ESM, no DOM, no extra dependencies). Cover: `none`/empty/undefined, combined tags, unknown tags skipped; slug accept/reject, 40-character cap, diacritics, symbols-only name; field-name regex, reserved names, duplicates; curl single-quote escaping; tokenizer output joined equals `JSON.stringify(value, null, 2)` for nested values and escaped strings.
  - Run `node --test client/src/lib` and fix failures.
  - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 14.6, 14.7, 14.8, 6.2, 6.3, 6.6_

- [x] 3. Implement the Api_Client and core hooks
  - Create `client/src/lib/api.js` with `ApiError`, `request` (unwraps `{ data }`, 204 returns `null`, error body to `ApiError`, `NETWORK_ERROR` fallback, optional `signal`) and the `api` object (health, fieldTypes, listEndpoints, createEndpoint, updateEndpoint, deleteEndpoint, listLogs, clearLogs) with URL-encoded slugs.
  - Create `client/src/hooks/usePolling.js` (interval, `enabled`, pause when hidden, immediate refresh on becoming visible), `useToasts.js` (max 4, 4000/6000 ms auto-dismiss) with a `ToastContext`, `useHealth.js` (1500 ms cold-start threshold, backoff 1000 to 5000 ms, 30 s polling after success) and `useFocusTrap.js` (Tab trap, Escape, focus restore).
  - Create `client/src/components/ToastRegion.jsx` with `aria-live="polite"`, close buttons with `aria-label`, and kind-based styling classes.
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 3.1, 3.3, 3.7, 7.1, 7.2, 7.3, 13.1, 13.2, 13.3, 13.4_

- [x] 4. Build the theme, app shell, header and cold-start overlay
  - Write `client/src/index.css`: all design tokens from design.md, reset, body background `#0b0a12` with the fog layer, grid layout (header, 280 px sidebar, main), buttons, inputs, chips, pills, skeleton, toast, modal and tab styles, focus rings and glow, keyframes (`fog`, `bob`, `shimmer`, `pop`, `fade`), and a `prefers-reduced-motion: reduce` block disabling all animation and transition.
  - Create `Header.jsx` (Creepster logo with faint glow, tagline "Mock APIs that misbehave on purpose"), `GhostIcon.jsx` (inline SVG with bob animation class), `HealthDot.jsx` (green "Alive" / amber "Waking…") and `ColdStartOverlay.jsx` (text "Summoning the ghost… free servers sleep, this takes ~30–60s", animated ghost, fade-out).
  - Wire `App.jsx` with `useHealth`, `ToastContext` provider, `ToastRegion`, the header, the overlay, and placeholder Sidebar and MainPanel areas.
  - _Requirements: 1.5, 3.2, 3.4, 3.5, 3.6, 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7_

- [x] 5. Implement endpoint list, selection and delete
  - Create `client/src/hooks/useEndpoints.js` (load when health is alive, default selection `users` else first, `select`, `reload`, `add`, `update`, `remove` with reselection rules).
  - Create `Sidebar.jsx`, `EndpointRow.jsx` (slug, field count, chaos badge when any chaos value is above 0, `aria-current` on selected, hover/focus-revealed delete icon button with `aria-label`), `Skeleton.jsx`, `EmptyState.jsx` ("No spirits here yet — create your first endpoint" with a create button) and an error state with Retry.
  - Create `ConfirmDialog.jsx` (`role="dialog"`, `aria-modal`, label, `useFocusTrap`, Escape, confirm and cancel buttons, busy state).
  - Wire delete in `App.jsx`: confirm, `api.deleteEndpoint`, success Toast, error Toast on failure, reselect, and a "+ New endpoint" button at the top of the Sidebar that sets the create-modal open state.
  - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 7.2, 7.3, 7.4, 7.5, 12.1, 12.2, 12.3, 12.4, 12.5_

- [x] 6. Implement the Create endpoint modal and Schema_Builder
  - Create `CreateModal.jsx` (name, slug with auto-suggest until the user edits it, record count 1-50, submit and cancel, busy label, focus trap, Escape, focus restore) and `SchemaBuilder.jsx` (rows with name input and Field_Type select from `api.fieldTypes`, add, remove, move up/down with `aria-label`s, 20-row limit, inline per-row errors).
  - Use `validators.js` for live validation; disable submit while any validation fails.
  - Submit `api.createEndpoint({ name, slug, schema, recordCount })` with the schema built in row order; on error keep the modal open and show `message`, `details.allowedTypes` and a slug-level message for `CONFLICT`; on success close, call `useEndpoints.add`, select the new Endpoint and show a success Toast.
  - Load field types once in `App.jsx` after health is alive and pass them down; show a loading or error state in the dropdown if unavailable.
  - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 6.9, 6.10, 6.11, 7.1, 7.2, 7.3, 7.4, 7.5_

- [x] 7. Implement the Main_Panel, tabs and Try it tab
  - Create `Tabs.jsx` (accessible `role="tablist"` with arrow-key navigation), `MainPanel.jsx` (renders only the active tab, shows an empty state when no Endpoint is selected) and `StatusPill.jsx`, `ChaosChips.jsx` (uses `parseChaosTags`; delay orange, error red, missing purple, none green).
  - Create `JsonViewer.jsx` building collapsible React elements from `tokenizeJson` with highlighted keys, strings, numbers, booleans and null; no `eval`, no `dangerouslySetInnerHTML`.
  - Create `TryTab.jsx`: GET label and full URL bar, "Copy URL" and "Copy as curl" (`buildCurl`, `navigator.clipboard`, Toast, copy-failure Toast), count input 1-50 with inline error, "fresh" toggle, "Summon" button with busy state, direct `fetch` to the mock URL, browser-measured time in ms, status pill (green 2xx, red otherwise including network failure), chaos chips from `X-Ghost-Chaos`, JSON viewer, error state; clear the response when the Endpoint changes.
  - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8, 8.9, 8.10, 8.11, 8.12, 2.6_

- [x] 8. Implement Haunt Storm
  - Create `client/src/hooks/useStorm.js` (20 sequential fetches with one `AbortController`, per-request `{ ok, status, ms, delayed, removed }` via `parseChaosTags`, summary `successPct`, `avgMs`, `fieldsRemoved`, `cancel`, abort on unmount or URL change).
  - Create `StormStrip.jsx` (20 squares, pop-in as each fills, green ok, red error, orange border when delayed, `aria-label` per square) and `StormSummary.jsx` (success %, average latency, fields removed, reveal animation).
  - Add the "Haunt Storm" and "Cancel" buttons to `TryTab.jsx`; disable "Summon" and "Haunt Storm" while running; show the summary of completed requests after cancel; add the CSS keyframes and classes to `index.css`, disabled under reduced motion.
  - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8_

- [x] 9. Implement the Chaos tab
  - Create `Slider.jsx` (label, `<input type="range">` with `aria-label`, live value label) and `ChaosTab.jsx` with sliders for `delayMs` (0-3000), `errorRate` and `missingFieldRate` (0-100), "Possess it" (3000/100/100), "Exorcise" (0/0/0), dirty indicator, and "Save" calling `api.updateEndpoint(slug, { chaos })`.
  - On success: success Toast, clear dirty, call `useEndpoints.update` so the Sidebar badge updates. On failure: error Toast, keep values and dirty state. Reload the draft when the selected Endpoint changes.
  - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 5.2_

- [x] 10. Implement the Logs tab
  - Create `LogsTab.jsx`: `api.listLogs({ slug, limit: 50 })` through `usePolling` at 3000 ms, paused while the document is hidden, newest-first table (time, status pill, latency ms, `ChaosChips`), skeleton rows on first load, empty state, inline refresh-error notice that keeps previous rows and does not produce Toasts.
  - Add "Clear logs" with `ConfirmDialog`, `api.clearLogs({ slug })`, success Toast with the deleted count and an emptied table; error Toast on failure.
  - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7_

- [x] 11. Accessibility and motion polish pass
  - Review every component for: `aria-label` on icon-only buttons, labelled inputs and sliders, visible focus rings, `aria-current`, `aria-selected` on tabs, `aria-live` regions for Try it status and storm summary, and no colour-only status (add text labels to pills and squares).
  - Confirm in `index.css` that fog, bob, shimmer, pop, overlay fade, toast and storm animations are all disabled under `prefers-reduced-motion: reduce`, and that glow and focus styles are applied to buttons, inputs, rows and tabs.
  - Check text colours against the token contrast values in design.md and adjust CSS variables where a pairing is below 4.5:1.
  - _Requirements: 4.5, 4.6, 4.7, 7.5, 9.8, 13.1_

- [x] 12. Update deploy config, build, and run the scripted smoke check
  - Read `render.yaml`, set `buildCommand` to `npm ci && npm run build` and replace the outdated "No client/ yet" comment; confirm `client/dist` is listed in `.gitignore`.
  - Run `npm run build` at the repository root and confirm `client/dist/index.html` exists.
  - Create `scripts/smoke.mjs` (ESM, global `fetch`, takes the base URL from `SMOKE_URL`, exits non-zero on any failed check) that verifies: `GET /api/health`; `GET /api/field-types`; `POST /api/endpoints` (and a duplicate slug returning 409 `CONFLICT`); `GET /api/mock/:slug` with `X-Ghost-Chaos` and `X-Ghost-Latency` headers; 20 sequential mock calls; `PATCH /api/endpoints/:slug` with `{ chaos }` and the mock headers then showing chaos tags; `GET /api/logs?slug=`; `DELETE /api/logs?slug=` returning `{ deleted }`; `DELETE /api/endpoints/:slug` returning 204; and `GET /` returning HTML containing `<div id="root">`.
  - Start the server in the background on a test port with `PORT=3999` and empty `DATABASE_URL`, run `node scripts/smoke.mjs` with `SMOKE_URL=http://localhost:3999`, then stop the server process.
  - Run `npm test` at the repository root and confirm all suites pass, including the `client/src/lib/*.test.js` files.
  - _Requirements: 15.1, 15.2, 15.3, 15.4, 15.5, 1.3_

- [x] 13. Add the records and storage helpers with unit tests
  - Create `client/src/lib/records.js` exporting `isImageUrl`, `toRecordList` and `cardFields` as specified in the design "Polish pass" section. No JSX, React or Vite imports.
  - Create `client/src/lib/storage.js` exporting `safeGet(key, storage)` and `safeSet(key, value, storage)`; the optional `storage` defaults to `globalThis.localStorage` read inside try/catch; every call is wrapped in try/catch; `safeGet` returns `null` and `safeSet` returns `false` on failure or missing storage.
  - Create `client/src/lib/records.test.js` (`node:test`, `node:assert/strict`) covering extensions in mixed case, query strings, known Faker hosts, `cdn.jsdelivr.net` with and without `/gh/faker-js`, non-http(s) protocols, non-strings, `toRecordList` for array, mixed array, object, null and string, and `cardFields` ordering, vanished fields, image by schema type `avatar`/`image`, extras after schema fields and a null schema.
  - Create `client/src/lib/storage.test.js` covering a working fake storage, a storage whose `getItem`/`setItem` throw, and missing (`null`/`undefined`) storage under `node --test`.
  - Run `node --test client/src/lib` and fix failures.
  - _Requirements: 20.1, 20.2, 20.3, 20.4, 20.5, 20.6, 20.7, 20.8, 20.9, 20.10, 20.11_

- [x] 14. Implement Haunt Storm inspection and the Response_Viewer
  - Update `client/src/hooks/useStorm.js` so each Storm_Result is `{ ok, status, ms, tags, delayed, removed, body, error }`: parse the text body with a JSON try/catch fallback to text, and set `error` to the failure message and `body` to `null` on a network failure. Keep `summary` unchanged.
  - Create `client/src/components/ResponseViewer.jsx` showing `StatusPill`, `{ms} ms`, `ChaosChips`, and the JSON viewer, plain text or error state moved out of `TryTab.jsx`; it takes a normalised `{ ok, status, statusText, ms, chaosHeader, body, error }`.
  - Update `client/src/components/StormStrip.jsx` so each square is a `button` inside its `li`, with `aria-pressed`, `aria-label`, `onSelect(index)` (activating the selected square again clears the selection), `disabled` for squares without a result; add `.storm-square--selected` (visible ring and glow) and button reset styles to `client/src/index.css`.
  - Update `client/src/components/TryTab.jsx`: keep `selected` and a `stormTouched` flag, derive the shown response (selected square, else last completed storm request after a storm, else the Summon response), clear the selection when a storm starts, when Summon is pressed and when the URL changes, and show "Nothing summoned yet" only when no response exists.
  - _Requirements: 16.1, 16.2, 16.3, 16.4, 16.5, 16.6, 16.7, 16.8, 16.9, 16.10_

- [x] 15. Add the JSON and Cards view toggle with record cards
  - Create `client/src/components/RecordCards.jsx` rendering up to 50 Record_Cards from `toRecordList(body)` and `cardFields(record, schema)`: `img` with `loading="lazy"`, non-empty `alt` and a load-error fallback for image fields, monospace truncated label/value rows with a `title`, nested values as single-line JSON, faded dashed "👻 vanished" placeholders, and a "N more records hidden (showing 50)" note.
  - Update `ResponseViewer.jsx` with the View_Toggle (`div role="group"`, "JSON" and "Cards" buttons with `aria-pressed`) taking `view`, `onViewChange` and `schema` props; render cards only for a 2xx response whose body yields at least one record, otherwise render the JSON or error view and a short muted note beside the toggle.
  - Update `TryTab.jsx` to hold `view` state (default `'json'`) and pass `endpoint.schema`.
  - Add `.seg*`, `.cards*` and `.rcard*` styles to `client/src/index.css` using existing tokens, with opacity/transform-only motion that is disabled under `prefers-reduced-motion: reduce`.
  - _Requirements: 18.1, 18.2, 18.3, 18.4, 18.5, 18.6, 18.7, 18.8, 18.9, 18.10, 18.11, 18.12_

- [x] 16. Add the Fresh data tooltip
  - In `client/src/components/TryTab.jsx` wrap the "Fresh data" toggle in a `span.tip-wrap`, add `span#try-fresh-tip.tip[role="tooltip"]` with the exact text "Off: stable seeded records (same data every call). On: adds ?fresh=true for brand-new random data each request.", and set `aria-describedby="try-fresh-tip"` on the checkbox.
  - Show the tooltip on `:hover` and `:focus-within`; hide it on Escape through a dismissed state that resets on `mouseleave` and `blur`.
  - Add `.tip-wrap` and `.tip` styles to `client/src/index.css` (opacity and transform transition, `max-width: 280px`, contrast at or above 4.5:1) and remove the transition under `prefers-reduced-motion: reduce`.
  - _Requirements: 19.1, 19.2, 19.3, 19.4, 19.5, 19.6, 19.7_

- [x] 17. Add the How it works strip
  - Create `client/src/components/HowItWorks.jsx`: `section` with `aria-label="How it works"`, an ordered list of the three steps "1) Define a schema", "2) Get a live mock URL", "3) Add chaos to test how your frontend survives slow, broken APIs" separated by `ArrowRight` icons with `aria-hidden`, and a dismiss `button` with `aria-label="Dismiss how it works"`.
  - Initialise visibility with `safeGet('ghost-api:howItWorksDismissed') !== '1'`; on dismiss hide it in state and call `safeSet('ghost-api:howItWorksDismissed', '1')` so storage failure still hides it for the session.
  - Render it in `client/src/components/MainPanel.jsx` above `Tabs`, only when an endpoint is selected, outside the keyed tab panel.
  - Add `.howto*` styles to `client/src/index.css`: one row at 1280 px with the sidebar, `flex-wrap: wrap` for narrower widths, existing surface and border tokens.
  - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.5, 17.6, 17.7_

- [x] 18. Final verification: tests, build, smoke check and headless UI drive
  - Run `npm test` at the repository root and confirm all suites pass, including `records.test.js` and `storage.test.js`.
  - Run `npm run build` at the repository root and confirm `client/dist/index.html` exists.
  - Start the built server in the background with `PORT=3999` and an empty `DATABASE_URL`, record its PID, and run `node scripts/smoke.mjs` with `SMOKE_URL=http://localhost:3999`.
  - Write a throwaway script in the OS temp directory that launches headless Edge with remote debugging and drives it over the Chrome DevTools Protocol using Node's built-in `WebSocket`. Cover: create an endpoint, Summon, Haunt Storm, clicking a storm square shows that request's status, ms, chips and body in the viewer, setting `missingFieldRate` through the Chaos tab and saving, the Cards toggle showing "vanished" placeholders, dismissing How it works and confirming it stays dismissed after a reload, the fresh tooltip becoming visible on keyboard focus, logs listing, clearing logs, and deleting the endpoint.
  - Capture screenshots at 1280 px width for the Try it tab with cards and with the storm selection, and inspect them for layout problems (one-row How it works strip, no overflow).
  - Stop only the server and Edge processes this task started, by recorded PID, and delete the temp script and profile directory; fix any failure found and rerun the failed step.
  - _Requirements: 15.3, 15.4, 15.5, 16.1, 16.2, 16.3, 16.6, 16.7, 17.4, 17.5, 18.2, 18.7, 19.3_

- [x] 19. Add the first-visit pure helpers with unit tests
  - Create `client/src/lib/tour.js` (`TOUR_SEEN_KEY = 'ghost-api:tourSeen'`, `TOUR_STEPS` with the seven exact texts, order and `[data-tour="..."]` selectors from design.md, and `resolveSteps(isPresent)`), `descriptions.js` (`describeEndpoint` with the three demo texts, the "id, name, email +2 more" fallback and "No fields yet"), `snippets.js` (`jsString`, `buildFetchSnippet`) and `templates.js` (`TEMPLATES` Blank, Users, Products with a `color` field, Blog posts; `templateRows`). No JSX, React, `driver.js` or Vite imports.
  - Add `isHexColor` to `client/src/lib/records.js`.
  - Create `tour.test.js`, `descriptions.test.js`, `snippets.test.js` and `templates.test.js`, and extend `records.test.js`, covering the cases listed in the design "First-visit polish tests" section (exact tour texts and order, `resolveSteps` skipping, hostile URL literals round-tripping through `JSON.parse`, every template field name passing `validateFieldName` with valid contract Field_Types and unique names, hex colour accept and reject cases).
  - Run `node --test client/src/lib` and fix failures.
  - _Requirements: 22.1, 22.2, 22.7, 23.3, 23.4, 23.5, 23.7, 24.3, 24.4, 24.8, 25.4, 25.5, 26.2_

- [x] 20. Create the reusable Tooltip component and apply it to the six controls
  - Create `client/src/components/Tooltip.jsx` (render-prop child receiving the `aria-describedby` id from `useId()`, `span.tip-wrap` wrapper, always-in-DOM `span.tip[role="tooltip"]`, props `text`, `placement` (`top`/`bottom`) and `align` (`start`/`center`/`end`), Escape to hide until the next hover or focus, single line).
  - Replace the Fresh_Tooltip markup and `tipDismissed` state in `TryTab.jsx` with `Tooltip`, and wrap Summon, Haunt Storm and Copy as curl; wrap "Possess it" and "Exorcise" in `ChaosTab.jsx`. Use the exact texts from Requirement 28.4 and the alignments from the design so nothing clips at 1280 px.
  - Update `.tip-wrap` and `.tip` in `client/src/index.css` for one-line text, the placement and alignment modifiers, contrast of at least 4.5:1, and no transition under `prefers-reduced-motion: reduce`.
  - _Requirements: 28.1, 28.2, 28.3, 28.4, 28.5, 28.6, 28.7, 28.8_

- [x] 21. Replace the How it works strip with the Welcome card
  - Create `client/src/components/WelcomeCard.jsx` with the exact two paragraphs from Requirement 21 (first sentence "Got a frontend but no backend yet?" in `<strong>`, no literal `**` shown), the compact three-step `ol` below them, and a dismiss button with `aria-label="Dismiss welcome message"`; visibility from `safeGet('ghost-api:welcomeDismissed') !== '1'`, dismissal through `safeSet` and state.
  - Render it at the top of `MainPanel.jsx` in the loading, empty and selected states, outside the tab panels; remove the `HowItWorks` import and usage, delete `client/src/components/HowItWorks.jsx`, and replace `.howto*` styles in `client/src/index.css` with `.welcome*` styles using existing tokens.
  - _Requirements: 21.1, 21.2, 21.3, 21.4, 21.5, 21.6, 21.7, 21.8, 21.9_

- [x] 22. Improve the Sidebar rows and add the demo note
  - In `Sidebar.jsx` add the note "Demo endpoints — try one, or create your own" under the "Endpoints" heading, and add `data-tour="sidebar"` to the `aside` in `App.jsx` and `data-tour="new-endpoint"` to the New endpoint button.
  - In `EndpointRow.jsx` render the name in bold, the slug in small monospace underneath, the description from `describeEndpoint` on one ellipsised line, then the field count and chaos badge; remove the second name line and update the row `aria-label`.
  - Add the `.sidebar__note`, `.endpoint-row__name`, `.endpoint-row__slug` and `.endpoint-row__desc` styles to `client/src/index.css`.
  - _Requirements: 23.1, 23.2, 23.6, 22.13_

- [x] 23. Add the Use it in your app panel
  - Create `client/src/components/UseItPanel.jsx`: a `details` element closed by default with the summary "Use it in your app", two tabs "JavaScript fetch" and "curl" (JavaScript selected first), a `pre` with `buildFetchSnippet(url)` or `buildCurl(url)` as text, and a Copy button per snippet with an `aria-label`.
  - Render it in `TryTab.jsx` between the URL bar and the controls with the current `url`; extract the clipboard-and-Toast logic into one `copy` function reused by the URL bar, the curl button and the panel, with the error Toast "Copy failed".
  - Add `.useit*` styles to `client/src/index.css` using existing tokens and `--font-mono`.
  - _Requirements: 24.1, 24.2, 24.3, 24.5, 24.6, 24.7_

- [x] 24. Add Create modal templates and touched-based validation
  - In `CreateModal.jsx` add the "Start from" `role="group"` with Blank, Users, Products and Blog posts buttons using `aria-pressed`; choosing one fills the name and rows through `templateRows`, resets touched and submit-attempt state, and re-suggests the slug only while the slug is unedited.
  - In `SchemaBuilder.jsx` track `touched` per row (set on name blur) and accept `showRequired`; show "Field name is required." for an empty name only when touched or `showRequired`, and show pattern, reserved and duplicate messages as soon as the name is non-empty.
  - Make the submit button use `aria-disabled` while the form is invalid: clicking it sets the submit-attempt state, focuses the first invalid field and does not call the API.
  - Add the template button styles to `client/src/index.css`.
  - _Requirements: 25.1, 25.2, 25.3, 25.6, 25.7, 25.8, 25.9_

- [x] 25. Add the colour swatch and single id to Record cards
  - In `RecordCards.jsx` show `<span class="rcard__swatch" aria-hidden="true">` with the value as background before the value text when the field type (lower-cased) is `color` and `isHexColor(value)` is true.
  - Change the card header to show only `#N` where N is the scalar `id` value when present, otherwise the one-based position; remove the separate `rcard__id` element; filter out fields whose key is `id` or whose type is `id` (including vanished ones) from the body.
  - Add `.rcard__swatch` to `client/src/index.css` (small rounded square with a border from tokens).
  - _Requirements: 26.1, 26.3, 26.4, 26.5, 26.6_

- [x] 26. Keep the Try it state when switching tabs
  - Make `MainPanel.jsx` a controlled tab host (`tab` and `onTabChange` props, state held in `App.jsx`) that always renders `TryTab` (keyed by `endpoint.slug`) in a `role="tabpanel"` wrapper with `hidden={tab !== 'try'}`, and renders `ChaosTab` and `LogsTab` only while active, each in its own tabpanel with matching `aria-labelledby`.
  - Confirm `LogsTab` polling runs only while its tab is shown and that a running Haunt_Storm keeps running when Chaos or Logs is shown; record the decision (keep mounted, hidden) in a comment above the Try it panel.
  - _Requirements: 27.1, 27.2, 27.3, 27.4, 27.5, 27.6_

- [x] 27. Add the guided tour with driver.js
  - Run `npm install driver.js --prefix client` (current npm version 1.14.0) and confirm `client/package.json` lists it; import `driver.js/dist/driver.css` in `client/src/main.jsx` before `index.css`.
  - Add `data-tour` attributes: `url-bar` on the URL bar `div`, `summon`, `haunt-storm`, and `tab-chaos` and `tab-logs` through a `tourId` field on `Tabs.jsx` tab definitions (`data-tour="tab-<id>"`).
  - Create `client/src/hooks/useTour.js` (builds steps from `TOUR_STEPS` through `resolveSteps` with a visibility predicate, configures driver.js with `animate` and `smoothScroll` off under reduced motion, progress text "N of 7", buttons "Back", "Next", "Done" and a visible "Skip" button added in `onPopoverRender`, destroys the instance on unmount, and auto-starts once when health is alive, endpoints are ready, an endpoint is selected and the Try it tab is active, using `safeGet`/`safeSet` with `ghost-api:tourSeen` and a ref for the broken-storage case).
  - Add the Tour_Replay_Button (`HelpCircle` icon, `aria-label="Replay the tour"`, `Tooltip` text "Replay the tour", `placement="bottom"`, `align="end"`) to `Header.jsx`; in `App.jsx` it sets the tab to `try` and starts the tour after two animation frames.
  - Theme the popover, overlay, arrow, progress text and buttons in `client/src/index.css` under `.driver-popover.ghost-tour` with existing CSS variables and fonts.
  - _Requirements: 22.3, 22.4, 22.5, 22.6, 22.7, 22.8, 22.9, 22.10, 22.11, 22.12, 22.13_

- [x] 28. Final verification: tests, build, smoke check and headless UI drive
  - Run `npm test` at the repository root and confirm all suites pass, including the new `tour`, `descriptions`, `snippets`, `templates` and extended `records` tests.
  - Run `npm run build` at the repository root and confirm `client/dist/index.html` exists.
  - Start the built server in the background with `PORT=3999` and an empty `DATABASE_URL`, record its PID, and run `node scripts/smoke.mjs` with `SMOKE_URL=http://localhost:3999`.
  - Write a throwaway script in the OS temp directory that launches headless Edge with a fresh profile and remote debugging and drives it over the Chrome DevTools Protocol with Node's built-in `WebSocket`. Cover: the Welcome_Card exact text, bold first sentence and dismissal persisting after reload; the tour auto-starting on first visit with all seven steps and exact texts, Back, Next and Skip working, no auto-start after reload, and the "?" button replaying it; the Sidebar note, bold names, monospace slugs and descriptions; the Use it in your app snippets containing the real URL and copy; creating an endpoint through the Products template; the field-name required error hidden until blur or submit; Record cards showing a swatch for a `color` field and no duplicate id row; product images loading (`naturalWidth > 0` for picsum, reported as skipped if the network is offline); the response and storm persisting across Try it, Chaos and Logs tab switches; tooltips appearing on keyboard focus for Summon, Haunt Storm, Possess it, Exorcise, Fresh data and Copy as curl; chaos save, logs, clear and delete; and no console errors from the app.
  - Capture screenshots at 1280x800 (welcome card plus tour popover, Try it with the Use it panel open, cards with swatch, a tooltip) and inspect them for layout problems and clipped tooltips.
  - Stop only the server and Edge processes this task started, by recorded PID tree, and delete the temp script and profile directory; fix any failure found and rerun the failed step.
  - _Requirements: 21.2, 21.3, 21.6, 21.7, 22.1, 22.3, 22.4, 22.6, 22.9, 23.1, 23.2, 24.6, 24.7, 25.2, 25.6, 25.7, 26.1, 26.4, 27.2, 28.2, 28.4, 28.6_

- [x] 29. Make template slugs unique in the Create modal
  - In `client/src/lib/templates.js` add the pure helper `uniqueTemplateIdentity({ name, slug }, existingSlugs)` returning `{ name, slug }`: unchanged when the slug is unused, else `my-<slug>` / `My <Name>`, then `my-<slug>-2` / `My <Name> 2`, `-3`, and so on until unused; trim the base so the slug is at most 40 characters and passes `validateSlug`; accept `existingSlugs` as an array or a `Set`.
  - In `CreateModal.jsx` add the prop `existingSlugs`, and in `applyTemplate` pass the template name and `suggestSlug(name)` through the helper for every template except Blank; pass `endpoints.map((e) => e.slug)` from `App.jsx` (from `useEndpoints`).
  - Add unit tests in `client/src/lib/templates.test.js` for: no collision, one collision, a chain to `-2` and `-3`, the 40-character cap, the Blog posts template, and `existingSlugs` given as an array and as a `Set`.
  - Run `npm test` and `npm run build` at the repository root and confirm both pass.
  - _Requirements: 25.10, 25.11, 25.12_

## Notes

- All tasks are required; none are optional.
- Property-based tests are not used; helper unit tests live in task 2.
- Each task references requirement numbers in `requirements.md` for traceability.
- Manual UI review and the actual Render deployment are outside the coding tasks.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2", "3"] },
    { "id": 2, "tasks": ["4"] },
    { "id": 3, "tasks": ["5"] },
    { "id": 4, "tasks": ["6"] },
    { "id": 5, "tasks": ["7"] },
    { "id": 6, "tasks": ["8"] },
    { "id": 7, "tasks": ["9"] },
    { "id": 8, "tasks": ["10"] },
    { "id": 9, "tasks": ["11"] },
    { "id": 10, "tasks": ["12"] },
    { "id": 11, "tasks": ["13"] },
    { "id": 12, "tasks": ["14"] },
    { "id": 13, "tasks": ["15"] },
    { "id": 14, "tasks": ["16"] },
    { "id": 15, "tasks": ["17"] },
    { "id": 16, "tasks": ["18"] },
    { "id": 17, "tasks": ["19"] },
    { "id": 18, "tasks": ["20"] },
    { "id": 19, "tasks": ["21"] },
    { "id": 20, "tasks": ["22"] },
    { "id": 21, "tasks": ["23"] },
    { "id": 22, "tasks": ["24"] },
    { "id": 23, "tasks": ["25"] },
    { "id": 24, "tasks": ["26"] },
    { "id": 25, "tasks": ["27"] },
    { "id": 26, "tasks": ["28"] },
    { "id": 27, "tasks": ["29"] }
  ]
}
```
