import { createMemoryRepo } from './memory.js';
import { createPostgresRepo } from './postgres.js';

/**
 * Pick the storage backend: Postgres when a database URL is set,
 * otherwise an in-memory store (data is lost on restart).
 */
export function createRepo({ databaseUrl } = {}) {
  if (databaseUrl) {
    return createPostgresRepo({ connectionString: databaseUrl });
  }
  console.warn('DATABASE_URL is not set: using in-memory storage. Data is not persisted.');
  return createMemoryRepo();
}
