import { LIMITS, DEFAULTS } from '../config.js';
import { DuplicateSlugError } from './errors.js';

export { DuplicateSlugError };

// Copy a schema while preserving key order and avoiding prototype tricks.
const copySchema = (schema) => {
  const out = {};
  for (const key of Object.keys(schema)) {
    Object.defineProperty(out, key, {
      value: schema[key],
      enumerable: true,
      writable: true,
      configurable: true,
    });
  }
  return out;
};

const copyEndpoint = (e) => ({
  id: e.id,
  slug: e.slug,
  name: e.name,
  schema: copySchema(e.schema),
  recordCount: e.recordCount,
  chaos: { ...e.chaos },
  createdAt: e.createdAt,
  updatedAt: e.updatedAt,
});

const copyLog = (l) => ({ ...l });

/**
 * Creates an in-memory repo with the same async interface as the Postgres repo.
 * Each call returns an independent store (tests get a clean repo each time).
 */
export function createMemoryRepo() {
  const endpoints = new Map(); // slug -> endpoint (insertion order = creation order)
  let logs = []; // oldest first; ids increase monotonically
  let nextEndpointId = 1;
  let nextLogId = 1;

  return {
    storage: 'memory',

    async countEndpoints() {
      return endpoints.size;
    },

    async listEndpoints() {
      // Newest first; ids increase with creation so they break timestamp ties.
      return [...endpoints.values()].sort((a, b) => b.id - a.id).map(copyEndpoint);
    },

    async getEndpointBySlug(slug) {
      const e = endpoints.get(slug);
      return e ? copyEndpoint(e) : undefined;
    },

    async createEndpoint(data) {
      if (endpoints.has(data.slug)) throw new DuplicateSlugError(data.slug);
      const now = new Date().toISOString();
      const endpoint = {
        id: nextEndpointId++,
        slug: data.slug,
        name: data.name,
        schema: copySchema(data.schema),
        recordCount: data.recordCount ?? DEFAULTS.RECORD_COUNT,
        chaos: { ...DEFAULTS.CHAOS, ...(data.chaos ?? {}) },
        createdAt: now,
        updatedAt: now,
      };
      endpoints.set(endpoint.slug, endpoint);
      return copyEndpoint(endpoint);
    },

    async updateEndpoint(slug, patch = {}) {
      const e = endpoints.get(slug);
      if (!e) return undefined;
      if (patch.name !== undefined) e.name = patch.name;
      if (patch.schema !== undefined) e.schema = copySchema(patch.schema);
      if (patch.recordCount !== undefined) e.recordCount = patch.recordCount;
      if (patch.chaos !== undefined) e.chaos = { ...e.chaos, ...patch.chaos };
      // Guarantee updatedAt strictly advances, even within the same millisecond.
      const prev = Date.parse(e.updatedAt);
      e.updatedAt = new Date(Math.max(Date.now(), prev + 1)).toISOString();
      return copyEndpoint(e);
    },

    async deleteEndpoint(slug) {
      if (!endpoints.delete(slug)) return false;
      logs = logs.filter((l) => l.slug !== slug);
      return true;
    },

    async insertLog(entry) {
      logs.push({
        id: nextLogId++,
        slug: entry.slug,
        path: entry.path,
        status: entry.status,
        latencyMs: entry.latencyMs,
        chaos: entry.chaos,
        createdAt: new Date().toISOString(),
      });
      if (logs.length > LIMITS.MAX_RETAINED_LOGS) {
        logs = logs.slice(logs.length - LIMITS.MAX_RETAINED_LOGS);
      }
    },

    async listLogs({ slug, limit } = {}) {
      let result = slug === undefined ? logs : logs.filter((l) => l.slug === slug);
      result = result.slice().reverse(); // newest first by insertion order
      if (limit !== undefined) result = result.slice(0, Math.max(0, limit));
      return result.map(copyLog);
    },

    async clearLogs({ slug } = {}) {
      const before = logs.length;
      logs = slug === undefined ? [] : logs.filter((l) => l.slug !== slug);
      return before - logs.length;
    },
  };
}
