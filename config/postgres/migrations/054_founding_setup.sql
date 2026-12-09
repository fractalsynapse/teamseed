CREATE TABLE installation_founding (
  workspace_id text PRIMARY KEY REFERENCES installation_workspace(workspace_id),
  state text NOT NULL CHECK (state IN ('legacy','unclaimed','claimed','completed')),
  credential_digest text,
  credential_expires_at timestamptz,
  issuer text,
  subject text,
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  saved_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  draft jsonb NOT NULL DEFAULT '{"chambers":[]}'::jsonb,
  founder_identity_id text REFERENCES participant_identities(id),
  receipt jsonb,
  CHECK ((credential_digest IS NULL) = (credential_expires_at IS NULL)),
  CHECK (credential_digest IS NULL OR state = 'unclaimed'),
  CHECK ((issuer IS NOT NULL AND subject IS NOT NULL) = (state IN ('claimed','completed'))),
  CHECK ((receipt IS NOT NULL AND founder_identity_id IS NOT NULL) = (state = 'completed'))
);

INSERT INTO installation_founding (workspace_id, state)
SELECT workspace_id, 'legacy' FROM installation_workspace;

CREATE TABLE founding_browser_sessions (
  identifier_digest text PRIMARY KEY,
  workspace_id text NOT NULL REFERENCES installation_founding(workspace_id),
  issuer text NOT NULL,
  subject text NOT NULL,
  display_name text NOT NULL,
  email text NOT NULL,
  logout_hint text NOT NULL,
  expires_at timestamptz NOT NULL
);

CREATE TABLE founding_ratifications (
  id text PRIMARY KEY,
  workspace_id text NOT NULL REFERENCES installation_founding(workspace_id),
  version_id text NOT NULL UNIQUE REFERENCES governance_editions(id),
  recorded_by text NOT NULL REFERENCES workspace_participants(id),
  recorded_at timestamptz NOT NULL,
  ratified_on date NOT NULL,
  reference text NOT NULL
);

ALTER TABLE governance_adoptions
  ALTER COLUMN decision_id DROP NOT NULL,
  ADD COLUMN founding_source_id text UNIQUE REFERENCES founding_ratifications(id),
  ADD CHECK (num_nonnulls(decision_id, founding_source_id) = 1);
