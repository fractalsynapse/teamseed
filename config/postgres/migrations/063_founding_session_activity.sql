ALTER TABLE founding_browser_sessions ADD COLUMN absolute_expires_at timestamptz;

UPDATE founding_browser_sessions SET absolute_expires_at = expires_at;

ALTER TABLE founding_browser_sessions ALTER COLUMN absolute_expires_at SET NOT NULL;
