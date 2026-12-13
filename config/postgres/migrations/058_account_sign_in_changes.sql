CREATE TABLE account_sign_in_changes (
  id text PRIMARY KEY,
  identity_id text NOT NULL REFERENCES participant_identities(id),
  session_digest text NOT NULL,
  start_key text NOT NULL,
  request_digest text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('username', 'email', 'password')),
  proposed_value text,
  provider_snapshot text NOT NULL,
  code_digest text,
  new_email_code_digest text,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  state text NOT NULL CHECK (state IN ('sending', 'pending', 'delivery_failed', 'replaced', 'writing', 'unconfirmed', 'saved')),
  confirm_key text,
  created_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  saved_at timestamptz,
  UNIQUE (identity_id, session_digest, start_key)
);

CREATE INDEX account_sign_in_change_history ON account_sign_in_changes (identity_id, created_at DESC);
