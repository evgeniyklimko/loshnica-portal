-- Keep contact details private and out of public content views.
ALTER TABLE submissions ADD COLUMN editor_contact TEXT;

-- Per-user rolling limits without retaining IP addresses.
CREATE TABLE IF NOT EXISTS submission_rate_limits (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_submission_rate_user_created
  ON submission_rate_limits(user_id, created_at DESC);
