// Chaos engine: pure, individually testable steps. All inputs are treated as
// data only. `rng` is an injectable function returning a number in [0, 1).

export const SIMULATED_ERRORS = Object.freeze([
  Object.freeze({ status: 500, code: 'POSSESSED', message: 'The server has been possessed. Try again after the exorcism.' }),
  Object.freeze({ status: 502, code: 'SPIRIT_INTERCEPTED', message: 'A wandering spirit intercepted your request.' }),
  Object.freeze({ status: 503, code: 'GHOSTED', message: 'The service has ghosted you.' }),
  Object.freeze({ status: 429, code: 'TOO_MANY_SPIRITS', message: 'Too many spirits are haunting this endpoint. Slow down.' }),
]);

export function sleep(ms) {
  const n = Number(ms);
  if (!Number.isFinite(n) || n <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, n));
}

// Returns the delay in ms to wait (0 when none configured or invalid).
export function rollDelay(chaos) {
  const n = Number(chaos?.delayMs);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

// Returns { status, body: { error: { code, message, simulated: true } } } or null.
// Fires iff rng() < errorRate / 100; then a second rng() draw picks the error uniformly.
export function rollError(chaos, rng = Math.random) {
  const rate = Number(chaos?.errorRate);
  if (!Number.isFinite(rate) || rate <= 0) return null;
  if (!(rng() < rate / 100)) return null;
  const idx = Math.min(SIMULATED_ERRORS.length - 1, Math.floor(rng() * SIMULATED_ERRORS.length));
  const { status, code, message } = SIMULATED_ERRORS[idx];
  return { status, body: { error: { code, message, simulated: true } } };
}

// Removes each non-`id` field independently with probability missingFieldRate / 100
// (one rng() draw per non-id field per record). Fields whose schema type is `id`
// (case-insensitive) are never removed. Does not mutate the input.
// Returns { records, removedCount } where removedCount is the total fields removed.
export function applyFieldRemoval(records, schema, chaos, rng = Math.random) {
  const rate = Number(chaos?.missingFieldRate);
  const p = Number.isFinite(rate) && rate > 0 ? rate / 100 : 0;
  const isIdField = (name) => {
    if (!schema || !Object.hasOwn(schema, name)) return false;
    const type = schema[name];
    return typeof type === 'string' && type.toLowerCase() === 'id';
  };

  let removedCount = 0;
  const out = records.map((record) => {
    const copy = {};
    for (const key of Object.keys(record)) {
      if (p > 0 && !isIdField(key) && rng() < p) {
        removedCount++;
        continue;
      }
      Object.defineProperty(copy, key, { value: record[key], enumerable: true, writable: true, configurable: true });
    }
    return copy;
  });
  return { records: out, removedCount };
}

// 'none' or tags joined with ', ' in order: delay=<ms>ms, error=<status>, missing=<count>.
// A tag is included only when its effect was applied (delayMs > 0, errorStatus set, missingCount > 0).
export function buildChaosTags({ delayMs = 0, errorStatus = null, missingCount = 0 } = {}) {
  const tags = [];
  if (delayMs > 0) tags.push(`delay=${delayMs}ms`);
  if (errorStatus) tags.push(`error=${errorStatus}`);
  if (missingCount > 0) tags.push(`missing=${missingCount}`);
  return tags.length ? tags.join(', ') : 'none';
}
