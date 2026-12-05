CREATE TABLE browser_return_intents (
  id text PRIMARY KEY,
  browser_digest text NOT NULL,
  destination text NOT NULL,
  expires_at timestamptz NOT NULL
);
