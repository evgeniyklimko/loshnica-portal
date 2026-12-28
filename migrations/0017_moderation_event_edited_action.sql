-- Allow the owner dashboard to record direct administrative edits.
-- Preserve the existing audit history and all foreign-key relationships.

CREATE TABLE moderation_events_new (
  id TEXT PRIMARY KEY,
  submission_id TEXT NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  actor_kind TEXT NOT NULL CHECK (actor_kind IN ('author', 'admin')),
  actor_id TEXT,
  action TEXT NOT NULL
    CHECK (action IN ('created', 'edited', 'requested_changes', 'approved', 'published', 'rejected', 'hidden', 'restored', 'archived')),
  note TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO moderation_events_new (id, submission_id, actor_kind, actor_id, action, note, created_at)
SELECT id, submission_id, actor_kind, actor_id, action, note, created_at
FROM moderation_events;

DROP TABLE moderation_events;
ALTER TABLE moderation_events_new RENAME TO moderation_events;

CREATE INDEX idx_moderation_events_submission
  ON moderation_events(submission_id, created_at DESC);
