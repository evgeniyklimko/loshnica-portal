-- Support listing-level lifecycle updates without scanning all conversations.
CREATE INDEX IF NOT EXISTS idx_ride_conversations_ride_status
  ON ride_conversations(ride_id, status, updated_at DESC);
