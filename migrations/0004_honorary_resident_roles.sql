-- Separate a self-selected participant label from earned recognition.
-- Legacy users.badge remains untouched for a safe, non-destructive transition.
ALTER TABLE users ADD COLUMN participant_type TEXT NOT NULL DEFAULT 'Гость'
  CHECK (participant_type IN ('Гость', 'Житель Лошницы'));

-- A moderator can be revoked by the site administrator without deleting
-- the earned honorary-resident recognition.
ALTER TABLE users ADD COLUMN community_moderator_revoked_at TEXT;
ALTER TABLE users ADD COLUMN community_moderator_revoked_by TEXT;
ALTER TABLE users ADD COLUMN community_moderator_revoke_note TEXT;

-- Keep community-moderator decisions separate from the administrator-only
-- audit table whose actor_kind constraint intentionally excludes this role.
CREATE TABLE IF NOT EXISTS community_moderation_events (
  id TEXT PRIMARY KEY,
  submission_id TEXT NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  actor_id TEXT NOT NULL REFERENCES users(id),
  action TEXT NOT NULL CHECK (action IN ('published', 'rejected', 'archived')),
  note TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_community_moderation_submission
  ON community_moderation_events(submission_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_community_moderation_actor
  ON community_moderation_events(actor_id, created_at DESC);
