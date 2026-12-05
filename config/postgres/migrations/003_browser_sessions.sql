CREATE TABLE browser_sessions (
  identifier_digest text PRIMARY KEY,
  participant_id text NOT NULL,
  expires_at timestamptz NOT NULL
);
