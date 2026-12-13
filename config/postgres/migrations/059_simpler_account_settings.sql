ALTER TABLE browser_sessions ADD COLUMN authenticated_at timestamptz;
ALTER TABLE local_sign_in_continuations ADD COLUMN reauthentication_identity_id text;
ALTER TABLE account_sign_in_changes ADD COLUMN single_email_proof boolean NOT NULL DEFAULT false;

UPDATE account_sign_in_changes SET state = 'replaced', proposed_value = NULL,
  code_digest = NULL, new_email_code_digest = NULL WHERE state IN ('sending', 'pending');

CREATE TABLE account_reauthentication_intents (
  id text PRIMARY KEY,
  identity_id text NOT NULL REFERENCES participant_identities(id),
  session_digest text NOT NULL,
  request_key text NOT NULL,
  editor text NOT NULL CHECK (editor IN ('email', 'password')),
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  UNIQUE (session_digest, request_key)
);
