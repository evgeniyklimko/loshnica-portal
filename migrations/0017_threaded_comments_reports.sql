-- Add threaded comments, independent soft-hiding, reports and an append-only audit log.
-- Existing comments remain top-level (depth 0), visible, and retain their status.

ALTER TABLE comments ADD COLUMN parent_id TEXT REFERENCES comments(id) ON DELETE CASCADE;
ALTER TABLE comments ADD COLUMN depth INTEGER NOT NULL DEFAULT 0
  CHECK (depth BETWEEN 0 AND 2);
ALTER TABLE comments ADD COLUMN hidden_at TEXT;
ALTER TABLE comments ADD COLUMN hidden_by TEXT REFERENCES users(id);
ALTER TABLE comments ADD COLUMN hidden_note TEXT
  CHECK (hidden_note IS NULL OR length(hidden_note) <= 1000);

CREATE INDEX IF NOT EXISTS idx_comments_parent_created
  ON comments(parent_id, created_at, id);
CREATE INDEX IF NOT EXISTS idx_comments_hidden_status
  ON comments(hidden_at, status, created_at DESC);

CREATE TABLE IF NOT EXISTS comment_reports (
  id TEXT PRIMARY KEY,
  comment_id TEXT NOT NULL REFERENCES comments(id) ON DELETE CASCADE,
  reporter_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason TEXT NOT NULL CHECK (reason IN (
    'spam',
    'harassment',
    'personal_data',
    'illegal_or_dangerous',
    'other'
  )),
  details TEXT CHECK (details IS NULL OR length(details) <= 1000),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'reviewed', 'dismissed')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_at TEXT,
  reviewed_by TEXT REFERENCES users(id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_comment_reports_one_pending
  ON comment_reports(comment_id, reporter_id)
  WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_comment_reports_status_created
  ON comment_reports(status, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_comment_reports_reporter_created
  ON comment_reports(reporter_id, created_at DESC);

CREATE TABLE IF NOT EXISTS comment_moderation_audit (
  id TEXT PRIMARY KEY,
  comment_id TEXT REFERENCES comments(id) ON DELETE SET NULL,
  report_id TEXT REFERENCES comment_reports(id) ON DELETE SET NULL,
  actor_id TEXT NOT NULL REFERENCES users(id),
  actor_role TEXT NOT NULL CHECK (actor_role IN ('owner', 'community_moderator')),
  action TEXT NOT NULL CHECK (action IN (
    'published',
    'rejected',
    'hidden',
    'restored',
    'report_reviewed',
    'report_dismissed'
  )),
  previous_state TEXT,
  new_state TEXT,
  note TEXT CHECK (note IS NULL OR length(note) <= 1000),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_comment_audit_comment_created
  ON comment_moderation_audit(comment_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_comment_audit_report_created
  ON comment_moderation_audit(report_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_comment_audit_actor_created
  ON comment_moderation_audit(actor_id, created_at DESC);
