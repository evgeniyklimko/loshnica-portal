-- Preserve the publisher's local wall-clock timezone for recurring weekday rides.
ALTER TABLE rides ADD COLUMN timezone_offset_minutes INTEGER NOT NULL DEFAULT 0
  CHECK (timezone_offset_minutes BETWEEN -840 AND 840);
