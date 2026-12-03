---
inclusion: always
---

# Product: Ghost API, your backend's evil twin

Category: Kiroween 2026, Frankenstein (Faker data generation + dynamic Express routing + chaos/fault injection + Postgres + live request logs, stitched into one tool).

Tagline: Build your frontend before your backend is ready. Then break it on purpose.

## Problem
Frontend developers wait for backends before they can build or test screens. Most apps are also never tested against slow or failing servers, so they freeze, crash or show blank screens in production.

## What Ghost API does
1. Create a mock REST endpoint in seconds: name + schema (field -> type) + record count.
2. Get a live, CORS-enabled URL (`/api/mock/:slug`) that returns realistic Faker data. Data is stable per endpoint (seeded) unless `?fresh=true`.
3. Chaos Mode per endpoint: response delay (0-3000 ms), error probability (0-100%), missing-field probability (0-100%). Simulated errors are clearly marked `simulated: true`.
4. Request history: every mock call logged with status, latency and the chaos applied.
5. Haunted Playground: renders the endpoint like a real app would, so you can watch loading, error and missing-data states happen live.

## Users
Frontend and mobile developers, students building projects, QA testers.

## Demo story (3-minute video)
Create endpoint -> copy URL -> data appears in the Playground -> turn on "Possessed" chaos preset -> app shows spinners, errors and haunted records -> request history shows exactly what happened -> "find these bugs before your users do".

## Scope rules
- Working MVP and a working deployment beat extra features.
- Out of scope unless everything else is done: auth, AI-generated schemas, non-GET methods, GraphQL, WebSockets, analytics, teams, billing.
- Never execute user-provided code. Schemas are data only.
