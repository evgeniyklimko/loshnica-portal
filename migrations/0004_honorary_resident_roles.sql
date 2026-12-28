-- Separate a self-selected participant label from earned recognition.
-- Legacy users.badge remains untouched for a safe, non-destructive transition.
ALTER TABLE users ADD COLUMN participant_type TEXT NOT NULL DEFAULT 'Гость'
  CHECK (participant_type IN ('Гость', 'Житель Лошницы'));
-- Preserve the intent of the old self-selected "Житель" label; retire
-- obsolete labels "Дачник" and "Водитель" into the neutral "Гость" choice.
UPDATE users SET participant_type = CASE
  WHEN badge = 'Житель' THEN 'Житель Лошницы'
  ELSE 'Гость'
END;
ALTER TABLE users ADD COLUMN honorary_resident_awarded_at TEXT;
-- Backfill only participants who already meet the published-material threshold.
UPDATE users SET honorary_resident_awarded_at = CURRENT_TIMESTAMP
WHERE honorary_resident_awarded_at IS NULL
  AND (SELECT COUNT(*) FROM submissions s WHERE s.author_id = users.id AND s.status = 'published') >= 5;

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

-- Administrator-only audit trail for granting or revoking community moderation.
CREATE TABLE IF NOT EXISTS community_moderator_admin_events (
  id TEXT PRIMARY KEY,
  target_user_id TEXT NOT NULL REFERENCES users(id),
  actor_user_id TEXT NOT NULL REFERENCES users(id),
  action TEXT NOT NULL CHECK (action IN ('revoked', 'restored')),
  note TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_community_moderator_admin_events_target
  ON community_moderator_admin_events(target_user_id, created_at DESC);
