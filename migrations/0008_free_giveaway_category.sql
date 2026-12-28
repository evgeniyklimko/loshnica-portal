-- Expand the submissions category constraint to support the dedicated free-giveaway section.
-- Preserve every submission, photo, moderation event and community moderation event.
CREATE TABLE _mig_0008_submissions AS SELECT * FROM submissions;
CREATE TABLE _mig_0008_submission_photos AS SELECT * FROM submission_photos;
CREATE TABLE _mig_0008_moderation_events AS SELECT * FROM moderation_events;
CREATE TABLE _mig_0008_community_moderation_events AS SELECT * FROM community_moderation_events;

DROP TABLE community_moderation_events;
DROP TABLE moderation_events;
DROP TABLE submission_photos;
DROP TABLE submissions;

CREATE TABLE submissions (
  id TEXT PRIMARY KEY,
  author_id TEXT NOT NULL REFERENCES users(id),
  category TEXT NOT NULL
    CHECK (category IN ('Новость', 'Событие', 'Объявление', 'Отдам бесплатно', 'Работа или услуга', 'История и воспоминание', 'Полезная информация', 'Другое')),
  title TEXT NOT NULL CHECK (length(title) BETWEEN 5 AND 120),
  body TEXT NOT NULL CHECK (length(body) BETWEEN 20 AND 5000),
  place TEXT,
  event_date TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('draft', 'pending', 'needs_info', 'approved', 'published', 'rejected', 'archived')),
  moderator_note TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  published_at TEXT,
  editor_contact TEXT
);

INSERT INTO submissions (
  id, author_id, category, title, body, place, event_date, status,
  moderator_note, created_at, updated_at, published_at, editor_contact
)
SELECT
  id, author_id, category, title, body, place, event_date, status,
  moderator_note, created_at, updated_at, published_at, editor_contact
FROM _mig_0008_submissions;

-- Copy submissions from the original table snapshot, created before the rebuild.

CREATE TABLE submission_photos (
  id TEXT PRIMARY KEY,
  submission_id TEXT NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  object_key TEXT NOT NULL UNIQUE,
  content_type TEXT NOT NULL
    CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp', 'image/heic')),
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 8388608),
  position INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO submission_photos SELECT * FROM _mig_0008_submission_photos;

CREATE TABLE moderation_events (
  id TEXT PRIMARY KEY,
  submission_id TEXT NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  actor_kind TEXT NOT NULL CHECK (actor_kind IN ('author', 'admin')),
  actor_id TEXT,
  action TEXT NOT NULL
    CHECK (action IN ('created', 'edited', 'requested_changes', 'approved', 'published', 'rejected', 'hidden', 'restored', 'archived')),
  note TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO moderation_events SELECT * FROM _mig_0008_moderation_events;

CREATE TABLE community_moderation_events (
  id TEXT PRIMARY KEY,
  submission_id TEXT NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  actor_id TEXT NOT NULL REFERENCES users(id),
  action TEXT NOT NULL CHECK (action IN ('published', 'rejected', 'archived')),
  note TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO community_moderation_events SELECT * FROM _mig_0008_community_moderation_events;

DROP TABLE _mig_0008_submissions;
DROP TABLE _mig_0008_submission_photos;
DROP TABLE _mig_0008_moderation_events;
DROP TABLE _mig_0008_community_moderation_events;

CREATE INDEX idx_submissions_status_created ON submissions(status, created_at DESC);
CREATE INDEX idx_submissions_author_created ON submissions(author_id, created_at DESC);
CREATE INDEX idx_submission_photos_parent ON submission_photos(submission_id, position);
CREATE INDEX idx_moderation_events_submission ON moderation_events(submission_id, created_at DESC);
CREATE INDEX idx_community_moderation_submission ON community_moderation_events(submission_id, created_at DESC);
CREATE INDEX idx_community_moderation_actor ON community_moderation_events(actor_id, created_at DESC);
