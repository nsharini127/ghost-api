---
inclusion: always
---

# Target project structure

```
ghost-api/
├── .kiro/
│   ├── steering/          # product.md, tech.md, structure.md, api-contract.md
│   ├── specs/             # ghost-api-backend, ghost-api-dashboard
│   └── hooks/
├── server/
│   ├── index.js           # entry: dotenv, create repo, listen
│   ├── app.js             # createApp({ repo }): middleware, routes, static client, error handler
│   ├── config.js          # LIMITS, defaults, PORT
│   ├── db/schema.sql      # endpoints, request_logs (applied on startup)
│   ├── lib/
│   │   ├── generator.js   # Faker field types, seeded record generation
│   │   ├── chaos.js       # chaos roll, field removal, simulated errors
│   │   ├── validate.js    # slug/name/schema/chaos validation
│   │   └── errors.js      # HttpError, asyncHandler
│   ├── repo/              # postgres.js, memory.js, seed.js, index.js
│   ├── routes/            # endpoints.js, logs.js, mock.js
│   └── tests/             # node:test suites
├── client/                # React + Vite + Tailwind
│   └── src/
│       ├── lib/api.js
│       ├── components/
│       ├── hooks/
│       ├── App.jsx
│       └── index.css
├── docs/KIRO_PLAYBOOK.md
└── package.json
```

Rules:
- Business logic lives in `server/lib/`; route files stay thin.
- Frontend components in `client/src/components/`; shared hooks in `client/src/hooks/`.
