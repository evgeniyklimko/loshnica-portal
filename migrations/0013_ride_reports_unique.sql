-- A person may report a specific ride only once, including under concurrent requests.
CREATE UNIQUE INDEX IF NOT EXISTS idx_ride_reports_one_per_user
  ON ride_reports(ride_id, reporter_id);
