CREATE TABLE local_sign_in_continuations (
  state text PRIMARY KEY,
  browser_digest text NOT NULL,
  verifier text NOT NULL,
  nonce text NOT NULL,
  destination text NOT NULL,
  expires_at timestamptz NOT NULL
);
