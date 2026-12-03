import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { LIMITS, DEFAULTS } from '../config.js';
import { DuplicateSlugError } from './errors.js';

export { DuplicateSlugError };

const SCHEMA_URL = new URL('../db/schema.sql', import.meta.url);

const iso = (v) => (v instanceof Date ? v.toISOString() : new Date(v).toISOString());

// pg parses JSON columns with JSON.parse, which keeps insertion order. Field names
// cannot start with a digit (validated), so no integer-like key reordering occurs.
const parseSchema = (v) => (typeof v === 'string' ? JSON.parse(v) : v);

const rowToEndpoint = (r) => ({
  id: r.id,
  slug: r.slug,
  name: r.name,
  schema: parseSchema(r.schema),
  recordCount: r.record_count,
  chaos: {
    delayMs: r.delay_ms,
    errorRate: r.error_rate,
    missingFieldRate: r.missing_field_rate,
  },
  createdAt: iso(r.created_at),
  updatedAt: iso(r.updated_at),
});

const rowToLog = (r) => ({
  id: r.id,
  slug: r.slug,
  path: r.path,
  status: r.status,
  latencyMs: r.latency_ms,
  chaos: r.chaos,
  createdAt: iso(r.created_at),
});

const isLocal = (cs) => /@(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i.test(cs) || /sslmode=disable/i.test(cs);

/**
 * Creates a Postgres-backed repo with the same async interface as the memory repo.
 * Schema is applied lazily; every method awaits the init promise.
 */
export function createPostgresRepo({ connectionString }) {
  const pool = new pg.Pool({
    connectionString,
    ...(isLocal(connectionString) ? {} : { ssl: { rejectUnauthorized: false } }),
  });

  let initPromise;
  const init = () => {
    if (!initPromise) {
      initPromise = readFile(SCHEMA_URL, 'utf8')
        .then((sql) => pool.query(sql))
        .then(() => undefined);
      // Allow retry on next call if startup failed.
      initPromise.catch(() => {
        initPromise = undefined;
      });
    }
    return initPromise;
  };

  const query = async (text, params) => {
    await init();
    return pool.query(text, params);
  };

  return {
    storage: 'postgres',

    init,

    async close() {
      await pool.end();
    },

    async countEndpoints() {
      const { rows } = await query('SELECT COUNT(*)::int AS n FROM endpoints');
      return rows[0].n;
    },

    async listEndpoints() {
      const { rows } = await query('SELECT * FROM endpoints ORDER BY id DESC');
      return rows.map(rowToEndpoint);
    },

    async getEndpointBySlug(slug) {
      const { rows } = await query('SELECT * FROM endpoints WHERE slug = $1', [slug]);
      return rows[0] ? rowToEndpoint(rows[0]) : undefined;
    },

    async createEndpoint(data) {
      const chaos = { ...DEFAULTS.CHAOS, ...(data.chaos ?? {}) };
      try {
        const { rows } = await query(
          `INSERT INTO endpoints (slug, name, schema, record_count, delay_ms, error_rate, missing_field_rate)
           VALUES ($1, $2, $3::json, $4, $5, $6, $7) RETURNING *`,
          [
            data.slug,
            data.name,
            JSON.stringify(data.schema),
            data.recordCount ?? DEFAULTS.RECORD_COUNT,
            chaos.delayMs,
            chaos.errorRate,
            chaos.missingFieldRate,
          ],
        );
        return rowToEndpoint(rows[0]);
      } catch (err) {
        if (err && err.code === '23505') throw new DuplicateSlugError(data.slug);
        throw err;
      }
    },

    async updateEndpoint(slug, patch = {}) {
      const c = patch.chaos ?? {};
      const { rows } = await query(
        `UPDATE endpoints SET
           name = COALESCE($2, name),
           schema = COALESCE($3::json, schema),
           record_count = COALESCE($4::int, record_count),
           delay_ms = COALESCE($5::int, delay_ms),
           error_rate = COALESCE($6::int, error_rate),
           missing_field_rate = COALESCE($7::int, missing_field_rate),
           updated_at = GREATEST(now(), updated_at + interval '1 millisecond')
         WHERE slug = $1 RETURNING *`,
        [
          slug,
          patch.name ?? null,
          patch.schema !== undefined ? JSON.stringify(patch.schema) : null,
          patch.recordCount ?? null,
          c.delayMs ?? null,
          c.errorRate ?? null,
          c.missingFieldRate ?? null,
        ],
      );
      return rows[0] ? rowToEndpoint(rows[0]) : undefined;
    },

    async deleteEndpoint(slug) {
      // FK cascade removes logs linked by endpoint_id; also remove any by slug.
      const { rowCount } = await query('DELETE FROM endpoints WHERE slug = $1', [slug]);
      await pool.query('DELETE FROM request_logs WHERE slug = $1', [slug]);
      return rowCount > 0;
    },

    async insertLog(entry) {
      await query(
        `INSERT INTO request_logs (endpoint_id, slug, path, status, latency_ms, chaos)
         VALUES ((SELECT id FROM endpoints WHERE slug = $1), $1, $2, $3, $4, $5)`,
        [entry.slug, entry.path, entry.status, entry.latencyMs, entry.chaos],
      );
      await pool.query(
        `DELETE FROM request_logs WHERE id NOT IN
           (SELECT id FROM request_logs ORDER BY id DESC LIMIT $1)`,
        [LIMITS.MAX_RETAINED_LOGS],
      );
    },

    async listLogs({ slug, limit } = {}) {
      const { rows } = await query(
        `SELECT * FROM request_logs
         WHERE ($1::text IS NULL OR slug = $1)
         ORDER BY id DESC
         LIMIT $2`,
        [slug ?? null, limit === undefined ? null : Math.max(0, limit)],
      );
      return rows.map(rowToLog);
    },

    async clearLogs({ slug } = {}) {
      const { rowCount } = await query(
        'DELETE FROM request_logs WHERE ($1::text IS NULL OR slug = $1)',
        [slug ?? null],
      );
      return rowCount;
    },
  };
}
