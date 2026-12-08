CREATE TABLE identity_connections (
  id text PRIMARY KEY,
  workspace_id text NOT NULL,
  provider text NOT NULL CHECK (provider = 'platfolio'),
  issuer text NOT NULL,
  client_id text NOT NULL,
  credential_ref text NOT NULL,
  state text NOT NULL CHECK (state IN ('configured', 'verified', 'failed', 'disabled')),
  revision integer NOT NULL DEFAULT 1,
  checked_at timestamptz,
  check_revision integer,
  check_succeeded boolean,
  enabled boolean NOT NULL DEFAULT FALSE,
  changed_by text,
  reason text,
  UNIQUE (workspace_id, provider)
);

ALTER TABLE local_sign_in_continuations ADD COLUMN connection_check_id text;
ALTER TABLE local_sign_in_continuations ADD COLUMN connection_check_revision integer;
