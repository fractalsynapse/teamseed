CREATE TABLE authority_grants (
  id text PRIMARY KEY,
  workspace_id text NOT NULL,
  participant_id text NOT NULL,
  team_id text,
  capabilities text[] NOT NULL CHECK (cardinality(capabilities) > 0),
  revision integer NOT NULL DEFAULT 1,
  issued_by text NOT NULL,
  issued_at timestamptz NOT NULL DEFAULT now(),
  reason text NOT NULL,
  revoked_by text,
  revoked_at timestamptz,
  revoke_reason text
);
CREATE INDEX authority_grant_active ON authority_grants (workspace_id, participant_id) WHERE revoked_at IS NULL;
