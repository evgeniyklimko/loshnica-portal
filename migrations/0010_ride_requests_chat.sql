-- Private ride responses, conversations and messages.
-- No public contact data is copied into these tables.
CREATE TABLE IF NOT EXISTS ride_requests (
  id TEXT PRIMARY KEY,
  ride_id TEXT NOT NULL REFERENCES rides(id) ON DELETE CASCADE,
  requester_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  requested_seats INTEGER NOT NULL DEFAULT 1 CHECK (requested_seats BETWEEN 1 AND 8),
  message TEXT NOT NULL DEFAULT '' CHECK (length(message) <= 500),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'declined', 'cancelled', 'completed')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  responded_at TEXT,
  UNIQUE (id, ride_id)
);

-- A user may retry after a declined/cancelled request, but cannot create
-- multiple simultaneously active requests for the same listing.
CREATE UNIQUE INDEX IF NOT EXISTS idx_ride_requests_one_active
  ON ride_requests(ride_id, requester_id)
  WHERE status IN ('pending', 'accepted');
CREATE INDEX IF NOT EXISTS idx_ride_requests_requester
  ON ride_requests(requester_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ride_requests_ride
  ON ride_requests(ride_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS ride_conversations (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL UNIQUE REFERENCES ride_requests(id) ON DELETE CASCADE,
  ride_id TEXT NOT NULL REFERENCES rides(id) ON DELETE CASCADE,
  driver_id TEXT NOT NULL REFERENCES users(id),
  passenger_id TEXT NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'confirmed', 'cancelled', 'completed', 'no_show')),
  terms_version INTEGER NOT NULL DEFAULT 1 CHECK (terms_version >= 1),
  terms_snapshot TEXT NOT NULL DEFAULT '{}',
  driver_confirmed_at TEXT,
  passenger_confirmed_at TEXT,
  confirmed_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  closed_at TEXT,
  CHECK (driver_id <> passenger_id),
  CHECK (
    (status <> 'confirmed') OR
    (driver_confirmed_at IS NOT NULL AND passenger_confirmed_at IS NOT NULL AND confirmed_at IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_ride_conversations_driver
  ON ride_conversations(driver_id, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_ride_conversations_passenger
  ON ride_conversations(passenger_id, status, updated_at DESC);

CREATE TABLE IF NOT EXISTS ride_messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES ride_conversations(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES users(id),
  body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 2000),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  read_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_ride_messages_conversation
  ON ride_messages(conversation_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ride_messages_sender
  ON ride_messages(sender_id, created_at DESC);
