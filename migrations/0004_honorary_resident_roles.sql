-- Separate a self-selected participant label from earned recognition.
-- Legacy users.badge remains untouched for a safe, non-destructive transition.
ALTER TABLE users ADD COLUMN participant_type TEXT NOT NULL DEFAULT 'Гость'
  CHECK (participant_type IN ('Гость', 'Житель Лошницы'));

-- A moderator can be revoked by the site administrator without deleting
-- the earned honorary-resident recognition.
ALTER TABLE users ADD COLUMN community_moderator_revoked_at TEXT;
ALTER TABLE users ADD COLUMN community_moderator_revoked_by TEXT;
ALTER TABLE users ADD COLUMN community_moderator_revoke_note TEXT;
