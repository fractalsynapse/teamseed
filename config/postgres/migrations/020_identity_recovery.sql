CREATE TABLE identity_recovery_cases (
  id text PRIMARY KEY,
  workspace_id text NOT NULL,
  participant_a text NOT NULL,
  participant_b text NOT NULL,
  revision integer NOT NULL DEFAULT 1,
  disposition jsonb,
  CHECK (participant_a <> participant_b)
);
CREATE UNIQUE INDEX identity_recovery_open_pair ON identity_recovery_cases (workspace_id, participant_a, participant_b)
  WHERE disposition IS NULL;
CREATE INDEX identity_recovery_workspace ON identity_recovery_cases (workspace_id, id);

CREATE TABLE identity_recovery_proofs (
  recovery_id text NOT NULL REFERENCES identity_recovery_cases (id),
  participant_id text NOT NULL,
  identity_id text NOT NULL REFERENCES participant_identities (id),
  verified_at timestamptz,
  expires_at timestamptz,
  PRIMARY KEY (recovery_id, participant_id),
  CHECK ((verified_at IS NULL) = (expires_at IS NULL)),
  CHECK (expires_at > verified_at)
);

ALTER TABLE identity_link_intents ADD COLUMN recovery_id text REFERENCES identity_recovery_cases (id);
ALTER TABLE local_sign_in_continuations ADD COLUMN recovery_id text REFERENCES identity_recovery_cases (id);
