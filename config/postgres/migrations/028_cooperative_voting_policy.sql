ALTER TABLE governance_books ADD UNIQUE (workspace_id, id);

CREATE TABLE cooperative_voting_policies (
  workspace_id text PRIMARY KEY REFERENCES local_fixture_manifests (workspace_id),
  document_id text NOT NULL,
  FOREIGN KEY (workspace_id, document_id) REFERENCES governance_books (workspace_id, id)
);

CREATE TABLE membership_capital_interests (
  membership_id text NOT NULL REFERENCES memberships (id),
  effective_at timestamptz NOT NULL,
  weight numeric(27, 9) NOT NULL CHECK (weight >= 0),
  evidence_ref text NOT NULL,
  PRIMARY KEY (membership_id, effective_at)
);
