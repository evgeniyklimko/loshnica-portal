-- Initial schema for the Loshnitsa community portal.
-- This migration is applied first to the isolated Preview database.
-- Public user submissions remain pending until an administrator publishes them.

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  telegram_sub TEXT NOT NULL UNIQUE,
  telegram_username TEXT,
  display_name TEXT NOT NULL,
  badge TEXT NOT NULL DEFAULT 'Гость'
    CHECK (badge IN ('Житель', 'Дачник', 'Водитель', 'Гость')),
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'suspended', 'deleted')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS auth_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen_at TEXT
);

CREATE TABLE IF NOT EXISTS submissions (
  id TEXT PRIMARY KEY,
  author_id TEXT NOT NULL REFERENCES users(id),
  category TEXT NOT NULL
    CHECK (category IN ('Новость', 'Событие', 'Объявление', 'Работа или услуга', 'История и воспоминание', 'Полезная информация', 'Другое')),
  title TEXT NOT NULL CHECK (length(title) BETWEEN 5 AND 120),
  body TEXT NOT NULL CHECK (length(body) BETWEEN 20 AND 5000),
  place TEXT,
  event_date TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('draft', 'pending', 'needs_info', 'approved', 'published', 'rejected', 'archived')),
  moderator_note TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  published_at TEXT
);

CREATE TABLE IF NOT EXISTS submission_photos (
  id TEXT PRIMARY KEY,
  submission_id TEXT NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  object_key TEXT NOT NULL UNIQUE,
  content_type TEXT NOT NULL
    CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp', 'image/heic')),
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 8388608),
  position INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS moderation_events (
  id TEXT PRIMARY KEY,
  submission_id TEXT NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  actor_kind TEXT NOT NULL CHECK (actor_kind IN ('author', 'admin')),
  actor_id TEXT,
  action TEXT NOT NULL
    CHECK (action IN ('created', 'edited', 'requested_changes', 'approved', 'published', 'rejected', 'hidden', 'restored', 'archived')),
  note TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON auth_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON auth_sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_submissions_status_created ON submissions(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_submissions_author_created ON submissions(author_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_submission_photos_parent ON submission_photos(submission_id, position);
CREATE INDEX IF NOT EXISTS idx_moderation_events_submission ON moderation_events(submission_id, created_at DESC);
