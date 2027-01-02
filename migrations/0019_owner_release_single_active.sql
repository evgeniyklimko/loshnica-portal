-- Enforce one active Save request even when two owner clicks arrive concurrently.
CREATE UNIQUE INDEX IF NOT EXISTS idx_owner_release_single_active
  ON owner_release_requests ((1))
  WHERE status IN ('queued', 'running');
