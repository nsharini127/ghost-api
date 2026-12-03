# Ghost API: Kiroween build playbook (Kiro builds everything)

Deadline: **Dec 4, 2:00 PM PT = Dec 5, 3:30 AM IST**. Target submission: **1:00 AM IST Dec 5**.

Plan: you write the intent (steering + API contract, already in this kit), Kiro builds the app through **two specs**: backend first, then dashboard. Hooks keep it honest. This is exactly what judges look for in `.kiro/`.

Rough credit use: backend spec 150-250, dashboard spec 200-350, fixes and hooks 100-200. That's about 450-800 of your ~1,400.

---

## 1. Setup (10 min)
1. Create an empty **public** GitHub repo `ghost-api` and clone it.
2. Copy everything from this kit into it (including hidden `.kiro/` and `.gitignore`).
3. Commit and push: "Steering docs and API contract".
4. Open the folder in Kiro. In the Kiro panel, go to **Steering** and check 4 files: product, tech, structure, api-contract.
5. Model: **Auto** for most work. Use a stronger model only for a stubborn bug.

How to run each spec:
- Review requirements.md, fix it in ONE message, approve. Then design.md, then tasks.md.
- Click **Start task** one at a time. After every 2-3 tasks: run it, check it, commit.
- Don't regenerate whole specs; ask for targeted changes.

## 2. Spec 1: backend (about 2.5-3.5 hrs)
Kiro panel > **Spec** > paste:

```
Create a spec named "ghost-api-backend" for the Ghost API backend. Follow all steering files exactly; api-contract.md is the source of truth for routes, payloads, limits and error codes.

Requirements:
1. Project setup: root package.json (type module) with the scripts listed in tech.md; server/ structure from structure.md; .env loading via dotenv; PORT default 3001.
2. Storage: a repo interface with identical Postgres (pg Pool) and in-memory implementations, chosen by whether DATABASE_URL is set (log a warning when using memory). Methods: countEndpoints, listEndpoints, getEndpointBySlug, createEndpoint, updateEndpoint, deleteEndpoint, insertLog, listLogs({slug, limit}), clearLogs({slug}). Tables: endpoints (slug unique, name, schema JSON, record_count 1-50, delay_ms 0-3000, error_rate 0-100, missing_field_rate 0-100, timestamps) and request_logs (endpoint_id nullable FK with ON DELETE CASCADE, slug, path, status, latency_ms, chaos text, created_at), with CHECK constraints, applied with CREATE TABLE IF NOT EXISTS on startup. Duplicate slug becomes a 409 CONFLICT. Keep only the newest 500 logs.
3. Fake data generator: all field types listed in api-contract.md mapped to Faker v9 functions (type names case-insensitive). Records are generated from a seed derived from the endpoint slug, so the same endpoint returns the same data and the first N records are identical for any count; ?fresh=true uses a random seed. Field type "id" is sequential from 1. Dates use a fixed reference date so seeded output is stable across days.
4. Management API exactly as in api-contract.md, including GET /api/field-types (type + example value), slug auto-generated from name when omitted, validation errors with helpful messages (unknown type errors include the allowed types in details), preview route (no chaos, not logged), max 200 endpoints (GRAVEYARD_FULL), rate limiting ~300 requests/min on /api.
5. Mock API: GET /api/mock/:slug and /api/mock/:slug/:id with CORS * and exposed X-Ghost-Chaos and X-Ghost-Latency headers. Chaos per request, in order: apply delay, then roll the error probability (pick one of 500 POSSESSED / 502 SPIRIT_INTERCEPTED / 503 GHOSTED / 429 TOO_MANY_SPIRITS with a spooky message and simulated: true), otherwise generate records and remove each non-id field with the missing-field probability. count is capped at 50 (400 if not a positive integer); a single-record id must be 1..recordCount (404 otherwise). Unknown slug returns a spooky 404. Every mock request is logged fire-and-forget: logging must never delay or break the response.
6. Seed 3 demo endpoints on an empty database (Users, Products, Haunted Posts with chaos 1200ms/25%/20%) unless SEED_DEMO=false.
7. If client/dist exists, serve it statically with an SPA fallback for non-/api routes; unknown /api routes return a JSON 404.
8. Tests with node:test against the in-memory repo: every field type generates a value; seeded stability; create + fetch; CORS header; count cap and validation; single record matches the collection; 409 duplicate; invalid schema and invalid JSON produce 400; 100% error rate always returns simulated errors; 100% missing-field rate keeps only id fields; delay is applied; preview ignores chaos; logs recorded and cleared; delete returns 204.

Keep the task list to 10-12 small ordered tasks. Get GET /api/mock/:slug working end-to-end early (with the memory repo) before Postgres and chaos.
```

**Check it works:** `npm test` all green; `npm run dev`; open http://localhost:3001/api/mock/users.

### Neon (10 min, any time before deploy)
neon.tech > new project (Singapore region) > copy the connection string > `cp .env.example .env` and paste it as `DATABASE_URL=...` > restart `npm run dev`. The log should show Postgres storage and 3 seeded demo endpoints.

## 3. Spec 2: dashboard (about 3-4 hrs)
Kiro panel > **Spec** > paste:

```
Create a spec named "ghost-api-dashboard" for the React frontend of Ghost API. The backend in server/ is built and tested; follow api-contract.md exactly and don't change server/ unless a task truly requires it (add tests if so). Build in client/ with React + Vite + Tailwind CSS v4 (@tailwindcss/vite) + lucide-react, JavaScript only. Vite dev server proxies /api to http://localhost:3001. Management calls go through client/src/lib/api.js.

Requirements:
1. App shell: dark spooky-but-professional theme (charcoal background, purple primary ~#8b5cf6, muted green ~#4ade80 for success, red for errors), ghost logo + "Ghost API" wordmark, tagline "Build your frontend before your backend is ready. Then break it on purpose." Left sidebar lists endpoints (name, /slug, chaos level dot) and has a "+ New endpoint" button. Selected endpoint persists in the URL hash.
2. Create endpoint: name, slug (auto from name, editable), record count (1-50), schema builder rows (field name + type dropdown from GET /api/field-types showing an example), add/remove rows, "Edit as JSON" toggle, quick templates (Users, Products, Blog posts). API validation errors shown inline.
3. Endpoint header: name, mock URL with copy button, record count, delete with confirm. Tabs: Overview, Chaos, Playground, History.
4. Overview: JSON preview (GET /api/endpoints/:slug/preview) with lightweight syntax colouring (no heavy libraries); fetch/axios/curl snippets with copy; edit schema and record count (PATCH).
5. Chaos: sliders for delay (0-3000 ms, step 100), error rate and missing-field rate (0-100%); presets Calm (0/0/0), Poltergeist (0ms/30%/0%), Haunted (0ms/0%/40%), Possessed (2000ms/50%/30%); Save (PATCH chaos); derived level label Calm / Restless / Haunted / Possessed; one-line explanation per setting.
6. Playground (most important for the demo): fetches /api/mock/:slug like a third-party app and renders records as cards (image/avatar fields as images, others as label/value). Fetch button + "auto-fetch every 2s" toggle. Loading skeleton while waiting, error panel with status + simulated message + Retry, "haunted" badge and placeholder on records missing schema fields. Shows last status, latency (X-Ghost-Latency) and chaos tags (X-Ghost-Chaos).
7. History: table of recent requests for the endpoint (time, path, status badge coloured by class, latency, chaos tags), polling GET /api/logs?slug= every 3s while visible, Clear button.
8. UX: loading/empty/error states everywhere; toast for copy/save/delete; great at 1280px+, usable on mobile.

Keep the task list to 12-15 small ordered tasks so the app is usable early (scaffold + api client + shell first, Playground before polish). Final task: verify `npm run build` at the repo root produces client/dist and `npm start` serves dashboard + API from one origin.
```

Run: terminal 1 `npm run dev`, terminal 2 `npm run dev:client`, then open http://localhost:5173.

## 4. Hooks (10 min, set up right after Spec 1 starts)
Kiro panel > **Agent Hooks** > **+**, then describe each hook in plain English:
1. **Backend test guard** (on save): "When a JavaScript file in server/ is saved, run `npm test`. If anything fails, explain the failing test and propose a minimal fix. If all pass, reply in one line."
2. **API contract sync** (on save): "When a file in server/routes/ is saved, compare the routes with .kiro/steering/api-contract.md and update the doc if they no longer match."
3. **Pre-demo UI audit** (manual trigger): "Review client/src for missing loading/empty/error states, hardcoded colours outside theme tokens, and accessibility issues. List problems and fix the top 5."

Note down any time a hook catches something; it makes a great line for the write-up.

## 5. Deploy (45-60 min)
1. Push everything (check `.kiro/` appears on github.com).
2. render.com > New > **Web Service** > pick the repo:
   - Build: `npm install && npm run build` | Start: `npm start` | Instance: Free
   - Env vars: `DATABASE_URL` = Neon string, `NODE_VERSION` = `22`
   - Health check path: `/api/health`
3. Test the live URL: dashboard loads, `/api/mock/users` returns JSON.
4. **Keep it awake for judges** (free Render sleeps when idle): cron-job.org > new job calling `https://<app>.onrender.com/api/health` every 10 minutes. Keep it as your only free Render service.
5. If Kiro or Render throws a deploy error you can't fix in 15 minutes, paste the log to Claude.

## 6. Demo video (under 3 minutes)
1. **0:00-0:20** Problem: frontends wait on backends; nobody tests broken backends.
2. **0:20-0:50** Create a "Restaurants" endpoint, copy the URL, show the raw JSON.
3. **0:50-1:30** Playground: cards render. Apply Possessed and auto-fetch: skeletons, 503 panel, haunted cards.
4. **1:30-1:50** History: statuses, latencies, chaos tags.
5. **1:50-2:40** Kiro: steering docs, both specs (requirements, design, tasks), a hook firing on save.
6. **2:40-3:00** Close with the live URL.

Wake the live site 1 minute before recording.

## 7. Devpost "How I used Kiro" (fill in)
- **Steering:** 4 always-on docs (product, tech, structure, API contract). The API contract was written first, so both specs built against the same source of truth and the frontend matched the backend first time.
- **Spec-driven development:** two specs, backend then dashboard, each requirements, then design, then tasks, executed task by task with commits. Mention what the requirements phase caught early (edit).
- **Hooks:** test guard on save, API-contract auto-sync, manual pre-demo UI audit. Mention one bug a hook caught (edit).
- **Vibe mode:** quick fixes and polish.

## 8. Submission checklist
- [ ] Public GitHub repo, MIT license visible in the About section
- [ ] `.kiro/` (steering, both specs, hooks) committed
- [ ] Live URL works (dashboard + `/api/mock/users`)
- [ ] Video under 3 minutes, public on YouTube
- [ ] Category: **Frankenstein**; all-student team for the student prize
- [ ] Kiro write-up done
- [ ] Submitted before 3:30 AM IST Dec 5 (target 1 AM)

## Timeline (IST)
| When | What |
|---|---|
| Thu 8-8:30 PM | Setup, steering check, start backend spec |
| Thu 8:30 PM-12 AM | Backend tasks, tests green, hooks set up |
| Fri morning-1 PM | Dashboard spec + tasks |
| Fri 1-3 PM | Playground + History polish |
| Fri 3-5:30 PM | Neon + Render deploy, cron ping |
| Fri 5:30-9 PM | Polish, README, record video |
| Fri 9 PM-1 AM | Write-up, Devpost form, submit |
