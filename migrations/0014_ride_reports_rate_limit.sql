-- Supports the per-reporter hourly abuse limit for ride reports.
CREATE INDEX IF NOT EXISTS idx_ride_reports_reporter_created
  ON ride_reports(reporter_id, created_at DESC);
