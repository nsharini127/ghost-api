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
- **Pure_Helpers**: The DOM-free modules in `client/src/lib/` (chaos-tag parser, slug and field-name validators, curl builder, JSON tokenizer, Records_Helper, Storage_Helper).
- **Storm_Result**: The record kept for one Haunt_Storm request: `ok`, `status`, `ms`, `tags`, `delayed`, `removed`, `body` (parsed JSON, or text when the body is not JSON) and `error` (the failure message for a network failure, otherwise null).
- **Response_Viewer**: The region of the Try_Tab below the controls that shows one response: status pill, latency in ms, Chaos_Chips and the body.
- **Selected_Square**: The Storm_Strip square the user has chosen for inspection.
- **How_It_Works_Strip**: The one-row banner above the tabs in the Main_Panel describing the three steps of using the Dashboard.
- **View_Toggle**: The segmented control in the Response_Viewer that switches between the "JSON" view and the "Cards" view.
- **Record_Card**: A small card in the Cards view that shows one record.
- **Vanished_Placeholder**: The faded, dashed-border "👻 vanished" entry shown on a Record_Card for a field that the Endpoint schema defines and the record lacks.
- **Records_Helper**: The module `client/src/lib/records.js` exporting `isImageUrl`, `toRecordList` and `cardFields`.
- **Storage_Helper**: The module `client/src/lib/storage.js` exporting `safeGet` and `safeSet`, which access `localStorage` without throwing.
- **Fresh_Tooltip**: The tooltip attached to the "Fresh data" toggle in the Try_Tab.
- **Welcome_Card**: The dismissible card at the top of the Main_Panel that explains the product and the three steps. It replaces the How_It_Works_Strip.
- **Guided_Tour**: The first-visit walkthrough of seven highlighted controls, rendered with the `driver.js` library.
- **Tour_Module**: The module `client/src/lib/tour.js` that holds the Guided_Tour step definitions and imports neither `driver.js` nor React.
- **Tour_Replay_Button**: The "?" icon button in the header that restarts the Guided_Tour.
- **Descriptions_Helper**: The module `client/src/lib/descriptions.js` exporting `describeEndpoint(endpoint)`, which returns the one-line description of an Endpoint.
- **Snippets_Helper**: The module `client/src/lib/snippets.js` exporting `buildFetchSnippet(url)` and, through `curl.js`, the curl snippet.
- **Use_It_Panel**: The collapsible "Use it in your app" panel under the URL bar of the Try_Tab.
- **Templates_Module**: The module `client/src/lib/templates.js` exporting the Create_Modal start templates Blank, Users, Products and Blog posts.
- **Tooltip_Component**: The reusable component `Tooltip.jsx` that shows a single-line `role="tooltip"` hint on hover and keyboard focus.
- **Hex_Colour**: A string of `#` followed by exactly 3, 4, 6 or 8 hexadecimal digits.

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

### Requirement 16: Haunt Storm inspection

**User Story:** As a developer, I want to click any square of a Haunt Storm and see that request's response, so that I can find out exactly what a failing or haunted request returned.

#### Acceptance Criteria

1. THE Storm_Strip SHALL render each of the 20 squares as a `button` element that is reachable with the Tab key and activated with Enter or Space.
2. WHEN the user activates a square that holds a Storm_Result, THE Storm_Strip SHALL mark that square as the Selected_Square, set `aria-pressed="true"` on it and `aria-pressed="false"` on all other squares, and show a visible highlight on it.
3. WHEN a Selected_Square exists, THE Response_Viewer SHALL show that request's status pill, latency in ms, Chaos_Chips and body, where the body is the parsed JSON, the text, or the network error message.
4. WHEN the user activates the Selected_Square again, THE Storm_Strip SHALL clear the selection and THE Response_Viewer SHALL return to the last completed request.
5. THE useStorm hook SHALL keep one Storm_Result per completed request for the duration of the storm.
6. WHEN a Haunt_Storm finishes or is cancelled and at least one request completed, THE Response_Viewer SHALL show the last completed request unless a Selected_Square exists.
7. WHEN the user activates "Summon", THE Response_Viewer SHALL show the Summon response and THE Storm_Strip SHALL clear the Selected_Square.
8. WHEN a Haunt_Storm starts, THE Storm_Strip SHALL clear the Selected_Square.
9. WHEN a Haunt_Storm has completed at least one request, THE Response_Viewer SHALL NOT show the "Nothing summoned yet" state.
10. WHILE a square holds no Storm_Result, THE Storm_Strip SHALL render that square as a disabled button.

### Requirement 17: How it works strip

**User Story:** As a first-time visitor, I want a short explanation of the three steps, so that I understand the product without reading documentation.

#### Acceptance Criteria

1. THE Main_Panel SHALL render the How_It_Works_Strip above the tabs, containing the text "1) Define a schema", "2) Get a live mock URL" and "3) Add chaos to test how your frontend survives slow, broken APIs" in that order, separated by arrows.
2. THE How_It_Works_Strip SHALL lay out its three steps in one row at a viewport width of 1280 px and SHALL wrap onto further lines when the available width is too small.
3. THE How_It_Works_Strip SHALL contain a dismiss button with an `aria-label`.
4. WHEN the user activates the dismiss button, THE Main_Panel SHALL hide the How_It_Works_Strip and THE Storage_Helper SHALL store the dismissal under the key `ghost-api:howItWorksDismissed`.
5. WHEN the Dashboard loads and the Storage_Helper reads the stored dismissal, THE Main_Panel SHALL hide the How_It_Works_Strip.
6. IF `localStorage` is unavailable or throws, THEN THE Main_Panel SHALL show the How_It_Works_Strip on load and SHALL hide it for the rest of the session after the user dismisses it.
7. WHILE no Endpoint is selected, THE Main_Panel SHALL show the empty or loading state without the How_It_Works_Strip.

### Requirement 18: Response view toggle and record cards

**User Story:** As a developer, I want to see responses as cards as well as raw JSON, so that I can see how my UI would render the data, including fields that chaos removed.

#### Acceptance Criteria

1. THE Response_Viewer SHALL render a View_Toggle with the options "JSON" and "Cards", exposed as a `radiogroup` with one `radio` per option or as buttons with `aria-pressed`.
2. WHEN the Try_Tab mounts, THE View_Toggle SHALL select "JSON".
3. WHEN the user selects an option, THE Response_Viewer SHALL apply it to every response shown until the Try_Tab unmounts.
4. WHILE "Cards" is selected and the response body is an array of objects or a single object, THE Response_Viewer SHALL render one Record_Card per record.
5. WHEN a record field value is a string for which `isImageUrl` returns true, or the Endpoint schema type of that field is `avatar` or `image` and the value is a string URL, THE Record_Card SHALL render the value as an `img` element with `loading="lazy"` and a non-empty `alt` attribute.
6. THE Record_Card SHALL render every other field as a row with the field name as label and the value in a monospace font, truncated with an ellipsis when it exceeds the row width.
7. WHEN the Endpoint schema defines a field and the record lacks that key, THE Record_Card SHALL render a Vanished_Placeholder for that field.
8. THE Record_Card SHALL list fields in Endpoint schema order, followed by record keys that are not in the schema.
9. IF the response is a network failure, the status is not 2xx, or the body is not an object or an array of objects, THEN THE Response_Viewer SHALL show the JSON or error view regardless of the View_Toggle selection.
10. THE Response_Viewer SHALL render at most 50 Record_Cards and SHALL show a note stating how many records are hidden when the array holds more.
11. THE Response_Viewer SHALL render nested object and array values in a Record_Card as single-line JSON text.
12. WHILE a Haunt_Storm request is shown in the Response_Viewer, THE Response_Viewer SHALL apply the View_Toggle the same way as for a Summon response.

### Requirement 19: Fresh data tooltip

**User Story:** As a user, I want to know what the "Fresh data" toggle does, so that I can choose it deliberately.

#### Acceptance Criteria

1. THE Fresh_Tooltip SHALL contain the text "Off: stable seeded records (same data every call). On: adds ?fresh=true for brand-new random data each request."
2. WHEN the user hovers the "Fresh data" toggle, THE Fresh_Tooltip SHALL become visible.
3. WHEN the "Fresh data" toggle receives keyboard focus, THE Fresh_Tooltip SHALL become visible.
4. WHEN the pointer leaves the toggle and the toggle does not have focus, THE Fresh_Tooltip SHALL become hidden.
5. WHEN the user presses Escape while the Fresh_Tooltip is visible, THE Fresh_Tooltip SHALL become hidden.
6. THE "Fresh data" toggle input SHALL reference the Fresh_Tooltip through `aria-describedby`, and THE Fresh_Tooltip SHALL have `role="tooltip"`.
7. WHILE Reduced_Motion is active, THE Fresh_Tooltip SHALL appear without animation.

### Requirement 20: Records and storage helpers

**User Story:** As a developer, I want the card and storage logic isolated and tested, so that regressions are caught by `npm test`.

#### Acceptance Criteria

1. WHEN `isImageUrl` receives an http or https URL string whose path ends in `png`, `jpg`, `jpeg`, `gif`, `webp` or `svg` (case-insensitive, query string ignored), THE Records_Helper SHALL return true.
2. WHEN `isImageUrl` receives an http or https URL on the host `picsum.photos`, `loremflickr.com`, `avatars.githubusercontent.com` or `cdn.jsdelivr.net` with a path starting `/gh/faker-js`, THE Records_Helper SHALL return true.
3. WHEN `isImageUrl` receives a non-string, an empty string, a non-http(s) URL or any other URL, THE Records_Helper SHALL return false.
4. WHEN `toRecordList` receives an array, THE Records_Helper SHALL return its elements that are plain objects; WHEN it receives a plain object, THE Records_Helper SHALL return a list containing that object; WHEN it receives any other value, THE Records_Helper SHALL return an empty list.
5. WHEN `cardFields(record, schema)` is called, THE Records_Helper SHALL return an ordered list of `{ key, type, value, kind }` with the schema fields first in schema order and the extra record keys after them in record order.
6. THE Records_Helper SHALL set `kind` to `vanished` for a schema field absent from the record, `image` for a string value that passes `isImageUrl` or for a string value of a schema field with type `avatar` or `image`, and `value` otherwise.
7. WHEN `schema` is null or undefined, THE Records_Helper SHALL return the record keys with `type` null.
8. WHEN `safeGet(key, storage)` is called with a storage whose `getItem` throws, or with a missing storage, THE Storage_Helper SHALL return null.
9. WHEN `safeSet(key, value, storage)` is called with a storage whose `setItem` throws, or with a missing storage, THE Storage_Helper SHALL return false, and otherwise SHALL store the value and return true.
10. WHEN `storage` is omitted, THE Storage_Helper SHALL use `globalThis.localStorage` if accessing it does not throw.
11. THE Records_Helper and THE Storage_Helper SHALL import no JSX, React or Vite-only modules.

### Requirement 21: Welcome card

**User Story:** As a first-time visitor, I want a short explanation of what Ghost API is for, so that I understand the product before I click anything.

#### Acceptance Criteria

1. THE Main_Panel SHALL render the Welcome_Card at its top and SHALL NOT render the How_It_Works_Strip; this requirement supersedes Requirement 17.
2. THE Welcome_Card SHALL contain a first paragraph with the text "👻 **Got a frontend but no backend yet?** Ghost API summons a fake one in seconds: describe your data and get a live link that returns realistic records." where the sentence "Got a frontend but no backend yet?" is rendered in bold and the markers `**` are not shown.
3. THE Welcome_Card SHALL contain a second paragraph with the text "Then possess it. Make it slow, make it crash, make fields vanish, and see if your app survives the haunting before real users ever do."
4. THE Welcome_Card SHALL contain, below the two paragraphs, an ordered list of the three steps "1) Define a schema", "2) Get a live mock URL" and "3) Add chaos to test how your frontend survives slow, broken APIs".
5. THE Welcome_Card SHALL contain a dismiss button with the `aria-label` "Dismiss welcome message".
6. WHEN the user activates the dismiss button, THE Main_Panel SHALL hide the Welcome_Card and THE Storage_Helper SHALL store the dismissal under the key `ghost-api:welcomeDismissed`.
7. WHEN the Dashboard loads and the Storage_Helper reads the stored dismissal, THE Main_Panel SHALL hide the Welcome_Card.
8. IF `localStorage` is unavailable or throws, THEN THE Main_Panel SHALL show the Welcome_Card on load and SHALL hide it for the rest of the session after the user dismisses it.
9. THE Welcome_Card SHALL remain mounted across tab switches of the Main_Panel and across Endpoint selection changes.

### Requirement 22: Guided tour

**User Story:** As a first-time visitor, I want a short guided tour of the main controls, so that I know what each part does without reading documentation.

#### Acceptance Criteria

1. THE Tour_Module SHALL define exactly seven steps in this order, each with a `data-tour` attribute selector and a text: the Sidebar with "These are your haunted APIs. Three demo ones are ready to try."; the "New endpoint" button with "Summon your own: name it and pick the fields you need."; the URL bar with "Your live mock link. Use it in your app like a real API."; the Summon button with "Call it once and see the data."; the Chaos tab with "Possess it: add delays, errors and vanishing fields."; the Haunt Storm button with "Fire 20 requests and watch how your API misbehaves."; and the Logs tab with "Every call is recorded here."
2. THE Tour_Module SHALL import neither `driver.js`, React nor any Vite-only module, so that `node --test` can load its test file.
3. WHEN the health check has succeeded, the Endpoint list has loaded, an Endpoint is selected, the Try_Tab is the active tab and the Storage_Helper reads no stored tour completion under the key `ghost-api:tourSeen`, THE Dashboard SHALL start the Guided_Tour once.
4. WHEN the Guided_Tour starts automatically, THE Dashboard SHALL store `ghost-api:tourSeen` through the Storage_Helper so that a reload does not start it again.
5. IF `localStorage` is unavailable or throws, THEN THE Dashboard SHALL start the Guided_Tour at most once per page load.
6. THE Guided_Tour SHALL show a popover per step with a "Back" button, a "Next" button (labelled "Done" on the last step) and a "Skip" button that closes the tour, plus a progress label of the form "N of 7".
7. IF the element for a step is missing from the document or has no layout box, THEN THE Guided_Tour SHALL omit that step.
8. THE Dashboard SHALL render the Tour_Replay_Button in the header with the `aria-label` "Replay the tour" and a Tooltip_Component with the text "Replay the tour".
9. WHEN the user activates the Tour_Replay_Button, THE Dashboard SHALL switch the Main_Panel to the Try_Tab and start the Guided_Tour from the first step, regardless of the stored completion.
10. WHILE Reduced_Motion is active, THE Guided_Tour SHALL run with driver.js animation disabled.
11. THE Dashboard SHALL style the Guided_Tour popover, overlay, buttons and progress label with the existing CSS variables for surface, border, glow, text and fonts.
12. WHEN the Guided_Tour closes, THE Dashboard SHALL return keyboard focus to the Tour_Replay_Button or leave it on the element the user last focused.
13. THE Dashboard SHALL mark each tour target with a stable `data-tour` attribute and SHALL NOT select tour targets by class name or text.

### Requirement 23: Sidebar endpoint descriptions

**User Story:** As a first-time visitor, I want each endpoint in the list to say what it contains, so that I can pick one without opening it.

#### Acceptance Criteria

1. THE Sidebar SHALL show, under the "Endpoints" heading, the note "Demo endpoints — try one, or create your own".
2. THE Sidebar row SHALL show the Endpoint `name` in bold with the slug underneath in small monospace text, and SHALL NOT show the name a second time anywhere in the row.
3. WHEN the Endpoint slug is `users`, `products` or `haunted-posts`, THE Descriptions_Helper SHALL return "Fake user profiles with avatars", "Product catalog with prices and ratings" or "Blog posts with chaos already switched on" respectively.
4. WHEN the Endpoint slug is not one of the three demo slugs, THE Descriptions_Helper SHALL return the first three schema field names joined with ", " followed by " +N more" when the schema has N further fields, for example "id, name, email +2 more".
5. IF the Endpoint schema has no fields or is missing, THEN THE Descriptions_Helper SHALL return "No fields yet".
6. THE Sidebar row SHALL show the description on one line, truncated with an ellipsis when it exceeds the row width, together with the field count and the chaos badge.
7. THE Descriptions_Helper SHALL import no JSX, React or Vite-only modules.

### Requirement 24: Use it in your app panel

**User Story:** As a developer, I want ready-to-paste code for the selected endpoint, so that I can use it in my app straight away.

#### Acceptance Criteria

1. THE Try_Tab SHALL render the Use_It_Panel directly under the URL bar, labelled "Use it in your app", closed on first render, exposing its state through `aria-expanded` or the native `details` open state.
2. WHEN the user opens the Use_It_Panel, THE Use_It_Panel SHALL show two tabs "JavaScript fetch" and "curl", with "JavaScript fetch" selected.
3. THE Snippets_Helper SHALL build the JavaScript snippet as an `async function` that calls `fetch(url)` inside `try`/`catch`, throws `new Error(...)` when `res.ok` is false, parses the body with `res.json()` and passes it to `console.log`.
4. THE Snippets_Helper SHALL embed the URL as a JavaScript string literal in which backslashes, quotes and line breaks are escaped, so that the snippet parses as valid JavaScript for any URL.
5. THE Use_It_Panel SHALL build the curl snippet with `buildCurl`.
6. THE Use_It_Panel SHALL fill both snippets with the current mock URL of the Try_Tab, including the count and fresh query parameters.
7. WHEN the user activates the copy button of a snippet, THE Use_It_Panel SHALL copy that snippet to the clipboard and show a success Toast, and WHEN copying fails THE Use_It_Panel SHALL show the error Toast "Copy failed".
8. THE Snippets_Helper SHALL import no JSX, React or Vite-only modules.

### Requirement 25: Create modal templates and validation timing

**User Story:** As a first-time visitor, I want to start from a template and not be scolded for empty fields I have not touched, so that creating an endpoint feels easy.

#### Acceptance Criteria

1. THE Create_Modal SHALL show a "Start from" group of four template buttons "Blank", "Users", "Products" and "Blog posts", with `aria-pressed="true"` on the chosen button and `aria-pressed="false"` on the others.
2. WHEN the user chooses a template, THE Create_Modal SHALL fill the name and the Schema_Builder rows from that template, and WHEN the user has not edited the slug THE Create_Modal SHALL suggest the slug from the filled name.
3. WHEN the user chooses "Blank", THE Create_Modal SHALL clear the name and set one empty field row.
4. THE Templates_Module SHALL use only Field_Types from the list in `.kiro/steering/api-contract.md`, give every field a name that passes `validateFieldName` and give every field within one template a unique name.
5. THE Templates_Module SHALL import no JSX, React or Vite-only modules.
6. WHILE a field name is empty and the field has not lost focus and no submit has been attempted, THE Schema_Builder SHALL NOT show the "Field name is required." message for that row.
7. WHEN a field name input loses focus while empty, or the user attempts to submit, THE Schema_Builder SHALL show the "Field name is required." message for each empty field name.
8. WHILE a field name is not empty, THE Schema_Builder SHALL show the pattern, reserved-name and duplicate-name messages immediately.
9. WHILE any validation fails, THE Create_Modal SHALL keep the submit button enabled only when the form is valid, as in Requirement 6.
10. WHEN a template fills the name and the slug AND the slug is used by an existing Endpoint, THE Create_Modal SHALL fill the slug `my-<slug>` and the name `My <Name>` instead.
11. WHEN the slug `my-<slug>` is also used by an existing Endpoint, THE Create_Modal SHALL try `my-<slug>-2` with the name `My <Name> 2`, then `my-<slug>-3` with `My <Name> 3`, and so on, until the slug is unused.
12. THE Templates_Module SHALL apply criteria 10 and 11 to the Users, Products and Blog posts templates, keep the resulting slug within 40 characters by trimming the base slug where needed so that it satisfies the slug rules, and leave the Blank template unchanged.

### Requirement 26: Record card colour swatch and single id

**User Story:** As a developer, I want colour values to show the colour and ids to appear once, so that cards are easy to read.

#### Acceptance Criteria

1. WHEN a Record_Card value row has the schema type `color` (compared case-insensitively) and the value is a Hex_Colour, THE Record_Card SHALL show a small swatch filled with that colour next to the value text.
2. THE Records_Helper SHALL export `isHexColor(value)` returning true for a Hex_Colour string and false for any other value, including non-strings, named colours and strings with surrounding spaces.
3. THE Record_Card SHALL mark the swatch `aria-hidden="true"` and SHALL keep the value text visible.
4. THE Record_Card header SHALL show only "#N", where N is the `id` value of the record when the record has a scalar `id`, and otherwise the one-based position of the record.
5. THE Record_Card body SHALL NOT render a row for a field whose schema type is `id` or whose key is `id`.
6. WHEN the schema defines an `id` field the record lacks, THE Record_Card SHALL NOT render a Vanished_Placeholder for it.

### Requirement 27: Persist results across tab switches

**User Story:** As a user, I want my last response and storm result to stay when I look at Chaos or Logs, so that I can compare settings with what I just saw.

#### Acceptance Criteria

1. THE Main_Panel SHALL keep the Try_Tab mounted while the Chaos_Tab or the Logs_Tab is shown and SHALL hide it with the `hidden` attribute.
2. WHEN the user returns to the Try_Tab, THE Try_Tab SHALL show the same response, Storm_Strip, Selected_Square, View_Toggle choice, count and fresh toggle as before the switch.
3. WHILE a Haunt_Storm is running and another tab is shown, THE Haunt_Storm SHALL keep running.
4. WHEN the selected Endpoint changes, THE Main_Panel SHALL unmount the Try_Tab of the previous Endpoint, which aborts any running Haunt_Storm.
5. WHILE the Logs_Tab is not shown, THE Dashboard SHALL send no log requests, as in Requirement 11.
6. THE Main_Panel SHALL keep the Chaos_Tab and the Logs_Tab mounted only while they are shown.

### Requirement 28: Control tooltips

**User Story:** As a first-time visitor, I want a short hint on the main controls, so that I know what each one does before I press it.

#### Acceptance Criteria

1. THE Tooltip_Component SHALL render its text in an element with `role="tooltip"` and a unique `id`, and SHALL set `aria-describedby` with that `id` on the wrapped control.
2. WHEN the pointer hovers the wrapped control or the control receives keyboard focus, THE Tooltip_Component SHALL show the tooltip.
3. WHEN the pointer leaves the wrapped control and the control does not have focus, THE Tooltip_Component SHALL hide the tooltip, and WHEN the user presses Escape THE Tooltip_Component SHALL hide it until the next hover or focus.
4. THE Dashboard SHALL attach a Tooltip_Component with these single-line texts: "Summon" with "Send one GET request to this mock endpoint"; "Haunt Storm" with "Fire 20 requests in a row to see how chaos plays out"; "Possess it" with "Max chaos: 3s delay, every request fails, every field vanishes"; "Exorcise" with "Turn all chaos off"; "Fresh data" with "Return new random data on every call instead of stable records"; "Copy as curl" with "Copy a terminal command that calls this endpoint".
5. THE Dashboard SHALL replace the Fresh_Tooltip text of Requirement 19 with the text of acceptance criterion 4 and SHALL keep the other behaviour of Requirement 19.
6. THE Tooltip_Component SHALL position the tooltip so that it stays inside the viewport at a width of 1280 px, for controls at the left and right edges of the Main_Panel.
7. WHILE Reduced_Motion is active, THE Tooltip_Component SHALL show the tooltip without animation.
8. THE Tooltip_Component SHALL keep the tooltip text on one line and SHALL use text colour with a contrast of at least 4.5:1 on its background.
