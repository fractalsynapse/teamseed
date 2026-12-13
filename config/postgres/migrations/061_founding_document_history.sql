ALTER TABLE installation_founding
  ADD COLUMN document_drafts jsonb NOT NULL DEFAULT '{"bylaws":null,"voting_policy":null}',
  ADD COLUMN ratifications jsonb NOT NULL DEFAULT '{}';

CREATE TABLE founding_document_drafts (
  workspace_id text NOT NULL REFERENCES installation_founding(workspace_id),
  kind text NOT NULL CHECK (kind IN ('bylaws', 'voting_policy')),
  id text NOT NULL,
  draft_number integer NOT NULL CHECK (draft_number > 0),
  parent_draft_id text,
  snapshot jsonb NOT NULL,
  PRIMARY KEY (workspace_id, kind, id),
  UNIQUE (workspace_id, kind, draft_number),
  FOREIGN KEY (workspace_id, kind, parent_draft_id) REFERENCES founding_document_drafts(workspace_id, kind, id)
);
ALTER TABLE founding_ratifications
  ADD COLUMN source_document_kind text,
  ADD COLUMN source_draft_id text,
  ADD CHECK ((source_document_kind IS NULL) = (source_draft_id IS NULL)),
  ADD FOREIGN KEY (workspace_id, source_document_kind, source_draft_id)
    REFERENCES founding_document_drafts(workspace_id, kind, id);
CREATE TABLE founding_draft_grants (
  workspace_id text NOT NULL REFERENCES installation_founding(workspace_id),
  id text NOT NULL,
  agent_id text NOT NULL,
  issuer text NOT NULL,
  client_id text NOT NULL,
  subject text NOT NULL,
  issued_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  payload jsonb NOT NULL,
  PRIMARY KEY (workspace_id, id)
);
CREATE INDEX founding_draft_grants_agent ON founding_draft_grants(workspace_id, agent_id, expires_at);
CREATE TABLE founding_draft_suggestions (
  workspace_id text NOT NULL,
  grant_id text NOT NULL,
  id text NOT NULL,
  submitted_at timestamptz NOT NULL,
  suggestion jsonb NOT NULL,
  PRIMARY KEY (workspace_id, id),
  UNIQUE (workspace_id, grant_id),
  FOREIGN KEY (workspace_id, grant_id) REFERENCES founding_draft_grants(workspace_id, id)
);
CREATE TABLE founding_draft_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  workspace_id text NOT NULL REFERENCES installation_founding(workspace_id),
  event text NOT NULL,
  actor_id text NOT NULL,
  target_id text NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
