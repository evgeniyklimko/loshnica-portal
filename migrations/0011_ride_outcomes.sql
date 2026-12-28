-- Independent post-trip confirmations by both participants.
ALTER TABLE ride_conversations ADD COLUMN driver_outcome TEXT
  CHECK (driver_outcome IS NULL OR driver_outcome IN ('completed', 'not_completed'));
ALTER TABLE ride_conversations ADD COLUMN passenger_outcome TEXT
  CHECK (passenger_outcome IS NULL OR passenger_outcome IN ('completed', 'not_completed'));
ALTER TABLE ride_conversations ADD COLUMN driver_outcome_at TEXT;
ALTER TABLE ride_conversations ADD COLUMN passenger_outcome_at TEXT;
