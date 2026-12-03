# Requirements Document

## Introduction

The Ghost API Dashboard is a React single-page application in `client/` that lets frontend developers create mock endpoints, call them, tune chaos, and inspect request logs. It talks to the existing Backend described in `.kiro/steering/api-contract.md` (the source of truth for routes, payloads, limits and error codes). It is built with Vite and served from `client/dist` by the Backend on the same origin. The Dashboard is JavaScript only, uses ES modules, plain CSS with CSS variables, and no UI framework or state library. The visual style is a haunted developer tool: near-black surfaces, spectral green, haunted purple, blood red and pumpkin orange accents, with subtle opacity/transform motion only.

## Glossary

- **Dashboard**: The React application in `client/`.
- **Backend**: The Express application in `server/` that serves the Management_API, the Mock_API and `client/dist`.
- **Management_API**: The `/api` routes other than `/api/mock`. Success bodies are `{ "data": ... }`; error bodies are `{ "error": { "code", "message", "details?" } }`.
- **Mock_API**: The `/api/mock/:slug` routes returning raw JSON with the headers `X-Ghost-Chaos` and `X-Ghost-Latency`.
- **Api_Client**: The module `client/src/lib/api.js`, the only module that calls the Management_API.
- **Api_Error**: The Error thrown by the Api_Client, carrying `code`, `message`, `details` and `status`.
- **Endpoint**: A mock definition with id, slug, name, schema, recordCount, chaos, createdAt, updatedAt and mockUrl.
- **Schema_Builder**: The form section of the Create_Modal that edits an ordered list of field rows (field name and Field_Type).
- **Field_Type**: A type name returned by `GET /api/field-types`.
- **Chaos_Settings**: The triple `delayMs` (0-3000), `errorRate` (0-100) and `missingFieldRate` (0-100).
- **Chaos_Tags**: The value `none` or the tags `delay=<ms>ms`, `error=<status>` and `missing=<count>` joined with `", "`, as found in the `X-Ghost-Chaos` header and in Log_Entry `chaos`.
- **Chaos_Chip**: A small coloured label for one parsed Chaos_Tag: delay orange, error red, missing purple, none green.
- **Sidebar**: The left panel listing Endpoints.
- **Main_Panel**: The panel showing the selected Endpoint with the tabs Try it, Chaos and Logs.
- **Try_Tab**, **Chaos_Tab**, **Logs_Tab**: The three tabs of the Main_Panel.
- **Create_Modal**: The modal dialog for creating an Endpoint.
- **Confirm_Dialog**: A modal dialog asking the user to confirm a destructive action.
- **Json_Viewer**: The collapsible, syntax-highlighted JSON display built from React elements.
- **Haunt_Storm**: The feature that fires 20 sequential requests at the selected Endpoint and summarises the results.
- **Storm_Strip**: The row of 20 squares showing the outcome of each Haunt_Storm request.
- **Toast**: A transient message region entry with auto-dismiss, announced through an `aria-live` region.
- **Cold_Start_Overlay**: The full-screen overlay shown while the Backend health check is not answering.
- **Health_Indicator**: The status dot in the header showing Alive or Waking.
- **Reduced_Motion**: The user setting `prefers-reduced-motion: reduce`.
- **Pure_Helpers**: The DOM-free modules in `client/src/lib/` (chaos-tag parser, slug and field-name validators, curl builder, JSON tokenizer).

## Requirements

### Requirement 1: Project scaffold and serving

**User Story:** As a developer, I want the Dashboard built by the existing root scripts and served by the Backend, so that one Render service delivers the whole product.

#### Acceptance Criteria

1. THE Dashboard SHALL provide `client/package.json` with `"type": "module"`, the dependencies `react`, `react-dom` and `lucide-react`, and the dev dependencies `vite` and `@vitejs/plugin-react`.
2. THE Dashboard SHALL provide a Vite configuration that proxies `/api` to `http://localhost:3001` in development and writes the production build to `client/dist`.
3. WHEN `npm run build` is run at the repository root, THE Dashboard SHALL produce `client/dist/index.html` and its assets.
4. THE Dashboard SHALL place function components one per file in `client/src/components/` with PascalCase file names, hooks in `client/src/hooks/`, and Pure_Helpers and the Api_Client in `client/src/lib/`.
5. THE Dashboard SHALL define all colours, radii, shadows and font families as CSS variables in `client/src/index.css`.
6. THE Dashboard SHALL load the fonts Creepster, Space Grotesk and JetBrains Mono from Google Fonts, using Creepster only for the logo, Space Grotesk for interface text and JetBrains Mono for JSON and code.
7. THE Dashboard SHALL use no Tailwind, no component library and no state library.

### Requirement 2: Api_Client

**User Story:** As a developer, I want one consistent way to call the Management_API, so that every view handles success and failure the same way.

#### Acceptance Criteria

1. WHEN a Management_API call returns a success status with a `{ "data": ... }` body, THE Api_Client SHALL resolve with the value of `data`.
2. WHEN a Management_API call returns status 204, THE Api_Client SHALL resolve with `null`.
3. IF a Management_API call returns an `{ "error": { "code", "message", "details?" } }` body, THEN THE Api_Client SHALL throw an Api_Error carrying `code`, `message`, `details` and the HTTP `status`.
4. IF a Management_API call fails because the network is unreachable or the body is not JSON, THEN THE Api_Client SHALL throw an Api_Error with code `NETWORK_ERROR` and a readable message.
5. THE Api_Client SHALL expose functions for `GET /api/health`, `GET /api/field-types`, `GET /api/endpoints`, `POST /api/endpoints`, `PATCH /api/endpoints/:slug`, `DELETE /api/endpoints/:slug`, `GET /api/logs` and `DELETE /api/logs`, and SHALL URL-encode every slug and query value.
6. THE Try_Tab and THE Haunt_Storm SHALL call `/api/mock/*` directly with `fetch` and SHALL NOT call it through the Api_Client.

### Requirement 3: Cold start and health

**User Story:** As a visitor on a sleeping free server, I want to see that the app is waking, so that I do not think it is broken.

#### Acceptance Criteria

1. WHEN the Dashboard loads, THE Dashboard SHALL request `GET /api/health`.
2. IF `GET /api/health` has not answered within 1500 ms of the first request, THEN THE Dashboard SHALL show the Cold_Start_Overlay with the text "Summoning the ghost… free servers sleep, this takes ~30–60s" and an animated ghost.
3. WHILE the health check has not succeeded, THE Dashboard SHALL retry it with exponential backoff starting at 1000 ms and capped at 5000 ms.
4. WHEN a health check succeeds, THE Dashboard SHALL fade out the Cold_Start_Overlay and load the Endpoint list.
5. WHILE the Backend answers health checks, THE Health_Indicator SHALL show a green dot with the label "Alive".
6. WHILE the Backend does not answer health checks, THE Health_Indicator SHALL show an amber dot with the label "Waking…".
7. WHILE the Dashboard is open, THE Dashboard SHALL repeat the health check every 30 seconds and pause it while the document is hidden.

### Requirement 4: Layout, header and theme

**User Story:** As a user, I want a polished, haunted-looking interface that is easy to scan, so that the tool feels professional and memorable.

#### Acceptance Criteria

1. THE Dashboard SHALL render a header containing the logo "Ghost API" with a floating ghost SVG, the tagline "Mock APIs that misbehave on purpose" and the Health_Indicator.
2. THE Dashboard SHALL render the Sidebar on the left and the Main_Panel on the right, and SHALL be usable at a viewport width of 1280 px.
3. THE Dashboard SHALL use the design tokens: background `#0b0a12`, card surface `#15131f`, border `rgba(255,255,255,0.08)`, radius 12 px, primary text `#ece9f5`, muted text `#8b86a3`, accents green `#39ff88`, purple `#a855f7`, red `#ff4d6d` and orange `#ff9f1c`.
4. THE Dashboard SHALL render an animated low-opacity fog gradient behind the content.
5. WHILE Reduced_Motion is active, THE Dashboard SHALL disable the fog, ghost bob, shimmer, pop-in, overlay and Haunt_Storm animations.
6. THE Dashboard SHALL give every interactive element a visible focus ring and a soft glow on hover and focus.
7. THE Dashboard SHALL keep text contrast at or above WCAG AA (4.5:1 for body text) on every surface.

### Requirement 5: Endpoint list and selection

**User Story:** As a user, I want to see all my endpoints and pick one, so that I can work on it.

#### Acceptance Criteria

1. WHEN the Endpoint list loads, THE Sidebar SHALL show each Endpoint with its slug and its field count.
2. WHERE an Endpoint has `delayMs`, `errorRate` or `missingFieldRate` above 0, THE Sidebar SHALL show a chaos badge on that Endpoint.
3. WHEN the Endpoint list loads and no Endpoint is selected, THE Dashboard SHALL select the Endpoint with slug `users` if present, otherwise the first Endpoint.
4. WHILE the Endpoint list is loading, THE Sidebar SHALL show skeleton rows with a shimmer.
5. IF the Endpoint list is empty, THEN THE Sidebar SHALL show the text "No spirits here yet — create your first endpoint" and a button that opens the Create_Modal.
6. IF loading the Endpoint list fails, THEN THE Sidebar SHALL show an error state with a Retry button and THE Dashboard SHALL show an error Toast.
7. WHEN the user clicks an Endpoint in the Sidebar, THE Main_Panel SHALL show that Endpoint and mark it as selected with `aria-current`.

### Requirement 6: Create endpoint

**User Story:** As a user, I want to create an endpoint with a schema in a form, so that I get a live mock URL in seconds.

#### Acceptance Criteria

1. WHEN the user activates "+ New endpoint", THE Dashboard SHALL open the Create_Modal containing name, slug, record count and the Schema_Builder.
2. WHEN the user types a name and has not edited the slug, THE Create_Modal SHALL suggest a slug derived from the name using lowercase letters, digits and single hyphens, at most 40 characters.
3. WHILE the user edits the slug, THE Create_Modal SHALL validate it against `^[a-z0-9]+(-[a-z0-9]+)*$` with a maximum length of 40 and show an inline message when invalid.
4. THE Schema_Builder SHALL let the user add a field row, remove a field row, and move a field row up or down, and SHALL limit the schema to 20 fields.
5. THE Schema_Builder SHALL offer the Field_Types returned by `GET /api/field-types` in a dropdown for each row.
6. IF a field name does not match `^[A-Za-z_][A-Za-z0-9_]{0,39}$`, is `__proto__`, `constructor` or `prototype`, or duplicates another field name, THEN THE Schema_Builder SHALL show an inline message on that row and THE Create_Modal SHALL disable submission.
7. IF the record count is not an integer from 1 to 50, THEN THE Create_Modal SHALL show an inline message and disable submission.
8. WHEN the user submits a valid form, THE Create_Modal SHALL call `POST /api/endpoints` with `name`, `slug`, `schema` in row order and `recordCount`.
9. IF `POST /api/endpoints` returns an error, THEN THE Create_Modal SHALL remain open and show the error `message` inline, show `details.allowedTypes` when present, and show a slug-level message when the code is `CONFLICT`.
10. WHEN `POST /api/endpoints` succeeds, THE Dashboard SHALL close the Create_Modal, add the Endpoint to the Sidebar, select it and show a success Toast.
11. WHILE a create request is in flight, THE Create_Modal SHALL disable the submit button and show a busy label.

### Requirement 7: Modal and dialog accessibility

**User Story:** As a keyboard or screen-reader user, I want modals that behave correctly, so that I can use every feature without a mouse.

#### Acceptance Criteria

1. WHILE the Create_Modal or a Confirm_Dialog is open, THE Dashboard SHALL keep keyboard focus inside it.
2. WHEN the user presses Escape while the Create_Modal or a Confirm_Dialog is open, THE Dashboard SHALL close it.
3. WHEN the Create_Modal or a Confirm_Dialog opens, THE Dashboard SHALL move focus into it, and WHEN it closes THE Dashboard SHALL return focus to the element that opened it.
4. THE Create_Modal and THE Confirm_Dialog SHALL have `role="dialog"`, `aria-modal="true"` and an accessible label.
5. THE Dashboard SHALL give every icon-only button an `aria-label`.

### Requirement 8: Try it

**User Story:** As a user, I want to call my endpoint and inspect the response, so that I see what a client would see.

#### Acceptance Criteria

1. THE Try_Tab SHALL show the method `GET` and the full `mockUrl` of the selected Endpoint.
2. WHEN the user activates "Copy URL", THE Try_Tab SHALL copy the URL including the current count and fresh query parameters to the clipboard and show a Toast.
3. WHEN the user activates "Copy as curl", THE Try_Tab SHALL copy a `curl` command for the same URL to the clipboard and show a Toast.
4. THE Try_Tab SHALL provide a count input accepting integers from 1 to 50 and a "fresh" toggle that adds `fresh=true`.
5. WHEN the user activates "Summon", THE Try_Tab SHALL send `GET` to the mock URL with `fetch` and show the status pill, the response time in ms measured by the browser, and the Chaos_Chips parsed from `X-Ghost-Chaos`.
6. THE Try_Tab SHALL colour the status pill green for 2xx statuses and red for all other statuses, including network failures.
7. THE Json_Viewer SHALL display the response body with syntax highlighting for keys, strings, numbers, booleans and null, and SHALL allow collapsing and expanding objects and arrays.
8. THE Json_Viewer SHALL build its output from React elements, SHALL NOT use `eval`, and SHALL NOT use `dangerouslySetInnerHTML`.
9. IF the count input is outside 1-50, THEN THE Try_Tab SHALL show an inline message and disable "Summon".
10. WHILE a Summon request is in flight, THE Try_Tab SHALL disable "Summon" and show a busy label.
11. IF the request fails before a response arrives, THEN THE Try_Tab SHALL show an error state with the failure message.
12. WHEN the selected Endpoint changes, THE Try_Tab SHALL clear the previous response.

### Requirement 9: Haunt Storm

**User Story:** As a developer, I want to fire a burst of requests and see how often they fail, so that I can judge my chaos settings quickly.

#### Acceptance Criteria

1. WHEN the user activates "Haunt Storm", THE Haunt_Storm SHALL send 20 `GET` requests to the mock URL one after another, each waiting for the previous to finish.
2. WHEN each request finishes, THE Storm_Strip SHALL fill the matching square with a pop-in animation: green for status 2xx, red for any other status or network failure.
3. WHERE a request has a `delay=` Chaos_Tag, THE Storm_Strip SHALL give that square an orange border.
4. WHEN all 20 requests finish, THE Haunt_Storm SHALL reveal a summary with the success percentage, the average latency in ms and the total fields removed (the sum of the `missing=<count>` values).
5. WHILE a Haunt_Storm is running, THE Dashboard SHALL disable "Summon" and "Haunt Storm" and show an enabled "Cancel" button.
6. WHEN the user activates "Cancel", THE Haunt_Storm SHALL abort the in-flight request, send no further requests, and show the summary of the completed requests.
7. WHEN the selected Endpoint changes or the Try_Tab unmounts during a Haunt_Storm, THE Haunt_Storm SHALL abort it.
8. WHILE Reduced_Motion is active, THE Storm_Strip SHALL fill squares without animation.

### Requirement 10: Chaos tab

**User Story:** As a user, I want to set delay, error and missing-field chaos with sliders, so that I can break my own app on purpose.

#### Acceptance Criteria

1. THE Chaos_Tab SHALL show three labelled sliders: `delayMs` from 0 to 3000, `errorRate` from 0 to 100 and `missingFieldRate` from 0 to 100, each with a live value label.
2. WHEN the user activates "Possess it", THE Chaos_Tab SHALL set the sliders to 3000, 100 and 100.
3. WHEN the user activates "Exorcise", THE Chaos_Tab SHALL set the sliders to 0, 0 and 0.
4. WHILE the slider values differ from the saved Chaos_Settings of the Endpoint, THE Chaos_Tab SHALL show a dirty-state indicator and enable "Save".
5. WHEN the user activates "Save", THE Chaos_Tab SHALL call `PATCH /api/endpoints/:slug` with `{ chaos }`, and on success show a success Toast, clear the dirty state and update the Sidebar chaos badge.
6. IF the save request fails, THEN THE Chaos_Tab SHALL keep the slider values, show an error Toast with the error message, and keep the dirty state.
7. WHEN the selected Endpoint changes, THE Chaos_Tab SHALL load the sliders from that Endpoint's saved Chaos_Settings.

### Requirement 11: Logs tab

**User Story:** As a user, I want to see what happened to each request, so that I can match app behaviour to injected chaos.

#### Acceptance Criteria

1. WHEN the Logs_Tab opens, THE Logs_Tab SHALL request `GET /api/logs?slug=<slug>&limit=50` and show a newest-first table with time, status, latency and Chaos_Chips.
2. WHILE the Logs_Tab is the active tab and the document is visible, THE Logs_Tab SHALL refresh the log list every 3 seconds.
3. WHILE another tab is active or the document is hidden, THE Logs_Tab SHALL send no log requests, and WHEN the document becomes visible again THE Logs_Tab SHALL refresh immediately.
4. WHEN the user confirms "Clear logs" in a Confirm_Dialog, THE Logs_Tab SHALL call `DELETE /api/logs?slug=<slug>`, show a success Toast with the deleted count and empty the table.
5. IF the log list is empty, THEN THE Logs_Tab SHALL show an empty state explaining that requests will appear here.
6. WHILE the first log request is loading, THE Logs_Tab SHALL show skeleton rows.
7. IF a log refresh fails, THEN THE Logs_Tab SHALL keep the previous rows and show an inline error notice without producing a Toast on every 3-second cycle.

### Requirement 12: Delete endpoint

**User Story:** As a user, I want to delete endpoints I no longer need, so that my list stays tidy.

#### Acceptance Criteria

1. WHEN the user hovers or focuses an Endpoint row in the Sidebar, THE Sidebar SHALL reveal a delete icon button labelled with the Endpoint slug.
2. WHEN the user activates the delete button, THE Dashboard SHALL open a Confirm_Dialog naming the Endpoint.
3. WHEN the user confirms, THE Dashboard SHALL call `DELETE /api/endpoints/:slug`, remove the Endpoint from the Sidebar and show a success Toast.
4. WHEN the deleted Endpoint was selected, THE Dashboard SHALL select `users` if present, otherwise the first remaining Endpoint, otherwise show the empty state.
5. IF the delete request fails, THEN THE Dashboard SHALL keep the Endpoint in the Sidebar and show an error Toast.

### Requirement 13: Toasts and feedback

**User Story:** As a user, I want clear feedback on every action, so that I know what succeeded and what failed.

#### Acceptance Criteria

1. THE Dashboard SHALL render a Toast region with `aria-live="polite"`.
2. WHEN a Toast is added, THE Dashboard SHALL display it and dismiss it automatically after 4000 ms for success and 6000 ms for error.
3. WHEN the user activates a Toast's close button, THE Dashboard SHALL dismiss that Toast immediately.
4. THE Dashboard SHALL limit the visible Toasts to 4 and drop the oldest first.

### Requirement 14: Pure helpers

**User Story:** As a developer, I want the pure logic isolated and tested, so that the UI is thin and regressions are caught by `npm test`.

#### Acceptance Criteria

1. THE chaos-tag parser SHALL convert a Chaos_Tags string into a list of `{ kind, label, value }` items where `kind` is one of `delay`, `error`, `missing` or `none`.
2. WHEN the chaos-tag parser receives `none`, an empty string or a missing value, THE chaos-tag parser SHALL return a single item of kind `none`.
3. WHEN the chaos-tag parser receives an unknown tag, THE chaos-tag parser SHALL skip that tag and keep the known tags.
4. THE slug validator SHALL accept exactly the strings matching `^[a-z0-9]+(-[a-z0-9]+)*$` with length 1-40, and the slug suggester SHALL return a valid slug for any name that contains at least one letter or digit.
5. THE field-name validator SHALL reject names that do not match `^[A-Za-z_][A-Za-z0-9_]{0,39}$` and the names `__proto__`, `constructor` and `prototype`.
6. THE curl builder SHALL return a single-line `curl` command that single-quotes the URL and escapes embedded single quotes.
7. THE JSON tokenizer SHALL split a JSON-serialisable value into tokens of kind key, string, number, boolean, null or punctuation whose concatenated text equals `JSON.stringify(value, null, 2)`.
8. THE Pure_Helpers SHALL import no JSX, no React and no Vite-only modules, so that `node --test` at the repository root can load their test files.

### Requirement 15: Production build and smoke check

**User Story:** As the maintainer, I want the deploy pipeline to build the Dashboard and be verified end to end, so that the Render deployment works the first time.

#### Acceptance Criteria

1. THE `render.yaml` file SHALL set `buildCommand` to `npm ci && npm run build`.
2. THE repository SHALL ignore `client/dist` in `.gitignore`.
3. WHEN `npm run build` completes, THE Backend started with an empty `DATABASE_URL` SHALL serve `client/dist/index.html` at `/` and for non-API paths.
4. WHEN the smoke script runs against the built Backend, THE smoke script SHALL exercise health, field types, endpoint creation, a mock call with chaos headers, 20 sequential mock calls, a chaos PATCH, log listing, log clearing and endpoint deletion, and SHALL exit with a non-zero code on any failed check.
5. WHEN `npm test` runs at the repository root, THE test runner SHALL pass with the client test files included.
