CREATE TABLE IF NOT EXISTS endpoints (
  id SERIAL PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  schema JSON NOT NULL,
  record_count INTEGER NOT NULL CHECK (record_count BETWEEN 1 AND 50),
  delay_ms INTEGER NOT NULL DEFAULT 0 CHECK (delay_ms BETWEEN 0 AND 3000),
  error_rate INTEGER NOT NULL DEFAULT 0 CHECK (error_rate BETWEEN 0 AND 100),
  missing_field_rate INTEGER NOT NULL DEFAULT 0 CHECK (missing_field_rate BETWEEN 0 AND 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS request_logs (
  id SERIAL PRIMARY KEY,
  endpoint_id INTEGER REFERENCES endpoints(id) ON DELETE CASCADE,
  slug TEXT NOT NULL,
  path TEXT NOT NULL,
  status INTEGER NOT NULL,
  latency_ms INTEGER NOT NULL,
  chaos TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_request_logs_slug_id ON request_logs (slug, id DESC);
