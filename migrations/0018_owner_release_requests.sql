-- Owner-authorized Save requests. This table exists only in the isolated Sandbox database.
CREATE TABLE IF NOT EXISTS owner_release_requests (
  id TEXT PRIMARY KEY,
  source_sha TEXT NOT NULL CHECK (length(source_sha) = 40),
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'running', 'succeeded', 'failed')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_at TEXT,
  workflow_run_url TEXT,
  error_code TEXT
);
CREATE INDEX IF NOT EXISTS idx_owner_release_requests_status_created
  ON owner_release_requests(status, created_at);
