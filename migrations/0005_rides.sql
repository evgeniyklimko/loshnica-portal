-- Local ride offers and passenger requests.
-- Every new ride starts pending and stays private until moderation.
CREATE TABLE IF NOT EXISTS rides (
  id TEXT PRIMARY KEY,
  author_id TEXT NOT NULL REFERENCES users(id),
  mode TEXT NOT NULL CHECK (mode IN ('driver', 'passenger')),
  origin TEXT NOT NULL CHECK (length(origin) BETWEEN 2 AND 120),
  destination TEXT NOT NULL CHECK (length(destination) BETWEEN 2 AND 120),
  via TEXT,
  departure_at TEXT NOT NULL,
  time_flexible INTEGER NOT NULL DEFAULT 0 CHECK (time_flexible IN (0, 1)),
  seats INTEGER NOT NULL DEFAULT 1 CHECK (seats BETWEEN 1 AND 8),
  fare TEXT NOT NULL DEFAULT 'Договорная',
  luggage INTEGER NOT NULL DEFAULT 0 CHECK (luggage IN (0, 1)),
  child_seat INTEGER NOT NULL DEFAULT 0 CHECK (child_seat IN (0, 1)),
  pets INTEGER NOT NULL DEFAULT 0 CHECK (pets IN (0, 1)),
  parcel INTEGER NOT NULL DEFAULT 0 CHECK (parcel IN (0, 1)),
  contact TEXT NOT NULL CHECK (length(contact) BETWEEN 2 AND 120),
  contact_public INTEGER NOT NULL DEFAULT 0 CHECK (contact_public IN (0, 1)),
  recurrence TEXT NOT NULL DEFAULT 'none' CHECK (recurrence IN ('none', 'weekdays')),
  expires_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'active', 'full', 'closed', 'expired', 'archived', 'rejected')),
  moderator_note TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  published_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_rides_public
  ON rides(status, departure_at, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_rides_author
  ON rides(author_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_rides_expiry
  ON rides(status, expires_at);

CREATE TABLE IF NOT EXISTS ride_moderation_events (
  id TEXT PRIMARY KEY,
  ride_id TEXT NOT NULL REFERENCES rides(id) ON DELETE CASCADE,
  actor_id TEXT NOT NULL REFERENCES users(id),
  actor_kind TEXT NOT NULL CHECK (actor_kind IN ('admin', 'community_moderator')),
  action TEXT NOT NULL CHECK (action IN ('published', 'rejected', 'archived', 'restored')),
  note TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_ride_moderation_ride
  ON ride_moderation_events(ride_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ride_moderation_actor
  ON ride_moderation_events(actor_id, created_at DESC);

CREATE TABLE IF NOT EXISTS ride_reports (
  id TEXT PRIMARY KEY,
  ride_id TEXT NOT NULL REFERENCES rides(id) ON DELETE CASCADE,
  reporter_id TEXT NOT NULL REFERENCES users(id),
  reason TEXT NOT NULL CHECK (length(reason) BETWEEN 3 AND 500),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'reviewed', 'dismissed')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_ride_reports_status
  ON ride_reports(status, created_at DESC);

CREATE TABLE IF NOT EXISTS ride_rate_limits (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_ride_rate_user_created
  ON ride_rate_limits(user_id, created_at DESC);
