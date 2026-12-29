-- Independent directory for local service providers and residents seeking help.
-- This migration must be applied to Preview D1 first; never apply to Production without owner approval.
CREATE TABLE IF NOT EXISTS services (
  id TEXT PRIMARY KEY,
  author_id TEXT NOT NULL REFERENCES users(id),
  mode TEXT NOT NULL CHECK (mode IN ('provider', 'seeker')),
  category TEXT NOT NULL CHECK (length(category) BETWEEN 2 AND 100),
  specialty TEXT NOT NULL CHECK (length(specialty) BETWEEN 2 AND 120),
  title TEXT NOT NULL CHECK (length(title) BETWEEN 5 AND 120),
  body TEXT NOT NULL CHECK (length(body) BETWEEN 20 AND 3000),
  place TEXT,
  service_area TEXT,
  service_format TEXT NOT NULL DEFAULT 'at_customer'
    CHECK (service_format IN ('at_provider', 'at_customer', 'mobile', 'remote', 'mixed')),
  price_note TEXT,
  availability_note TEXT,
  contact TEXT,
  contact_public INTEGER NOT NULL DEFAULT 0 CHECK (contact_public IN (0, 1)),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'published', 'rejected', 'archived')),
  moderator_note TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  published_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_services_public
  ON services(status, category, specialty, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_services_author
  ON services(author_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_services_mode_status
  ON services(mode, status, created_at DESC);
CREATE TABLE IF NOT EXISTS service_rate_limits (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_service_rate_user_created
  ON service_rate_limits(user_id, created_at DESC);
CREATE TABLE IF NOT EXISTS service_moderation_events (
  id TEXT PRIMARY KEY,
  service_id TEXT NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  actor_id TEXT NOT NULL REFERENCES users(id),
  action TEXT NOT NULL CHECK (action IN ('published', 'rejected', 'archived')),
  note TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_service_moderation_service
  ON service_moderation_events(service_id, created_at DESC);
