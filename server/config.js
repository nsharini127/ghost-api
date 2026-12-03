// NOTE: PORT is read when this module is first imported. ES module imports are
// hoisted, so server/index.js must load dotenv via `import 'dotenv/config'` as
// its FIRST import, before anything that imports this file.

export const LIMITS = Object.freeze({
  MAX_RECORDS: 50,
  MAX_FIELDS: 20,
  MAX_ENDPOINTS: 200,
  DELAY_MS: Object.freeze({ MIN: 0, MAX: 3000 }),
  RATE_PCT: Object.freeze({ MIN: 0, MAX: 100 }),
  MAX_RETAINED_LOGS: 500,
  LOG_PAGE: Object.freeze({ DEFAULT: 50, MAX: 200 }),
  NAME_MAX_LEN: 80,
  SLUG_MAX_LEN: 40,
  FIELD_NAME_RE: /^[A-Za-z_][A-Za-z0-9_]{0,39}$/,
  SLUG_RE: /^[a-z0-9]+(-[a-z0-9]+)*$/,
  RESERVED_FIELD_NAMES: Object.freeze(['__proto__', 'constructor', 'prototype']),
});

export const DEFAULTS = Object.freeze({
  RECORD_COUNT: 10,
  CHAOS: Object.freeze({ delayMs: 0, errorRate: 0, missingFieldRate: 0 }),
});

const parsedPort = Number.parseInt(process.env.PORT ?? '', 10);
export const PORT = Number.isInteger(parsedPort) && parsedPort > 0 ? parsedPort : 3001;
