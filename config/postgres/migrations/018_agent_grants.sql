CREATE TABLE agent_grants (
  id text PRIMARY KEY,
  workspace_id text NOT NULL,
  agent_id text NOT NULL,
  sponsor_id text NOT NULL,
  scopes text[] NOT NULL CHECK (cardinality(scopes) > 0),
  team_id text,
  target_ids text[] NOT NULL,
  expires_at timestamptz NOT NULL,
  revision integer NOT NULL DEFAULT 1,
  revoked_at timestamptz,
  revoke_reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX agent_grants_active ON agent_grants (workspace_id, agent_id, expires_at) WHERE revoked_at IS NULL;
CREATE INDEX agent_grants_sponsor ON agent_grants (workspace_id, sponsor_id, id);

ALTER TABLE governance_editions ADD COLUMN grant_id text REFERENCES agent_grants (id);
ALTER TABLE governance_editions ADD COLUMN sponsor_id text;
ALTER TABLE governance_books ADD COLUMN grant_id text REFERENCES agent_grants (id);
ALTER TABLE governance_books ADD COLUMN sponsor_id text;
