ALTER TABLE workspace_chambers DROP CONSTRAINT workspace_chambers_source_check,
  ADD CHECK (source IN ('teamseed_invitation', 'platfolio', 'employee_system', 'investor_admission', 'connected_system', 'unconfigured')),
  ADD COLUMN admission jsonb;

ALTER TABLE chamber_revisions ADD COLUMN admission jsonb;
ALTER TABLE memberships DROP CONSTRAINT memberships_source_check,
  ADD CHECK (source IN ('employee_system', 'platfolio', 'investor_admission', 'teamseed_invitation', 'connected_system')),
  ADD COLUMN admission_bylaw jsonb,
  ADD COLUMN admission_connection_id text;
ALTER TABLE membership_decisions ADD COLUMN admission_bylaw jsonb;

CREATE TABLE chamber_admission_holders (
  workspace_id text NOT NULL,
  chamber_id text NOT NULL,
  connection_id text NOT NULL,
  external_holder_id text NOT NULL,
  holder_kind text NOT NULL CHECK (holder_kind IN ('individual', 'organization')),
  holder_id text NOT NULL,
  evidence_ref text NOT NULL,
  verified_by text NOT NULL,
  verified_at timestamptz NOT NULL,
  PRIMARY KEY (workspace_id, chamber_id, connection_id, external_holder_id),
  UNIQUE (workspace_id, chamber_id, connection_id, holder_kind, holder_id),
  FOREIGN KEY (workspace_id, chamber_id) REFERENCES workspace_chambers(workspace_id, id)
);

CREATE TABLE chamber_eligibility_receipts (
  workspace_id text NOT NULL,
  chamber_id text NOT NULL,
  connection_id text NOT NULL,
  external_holder_id text NOT NULL,
  source_revision bigint NOT NULL CHECK (source_revision > 0),
  request_digest text NOT NULL,
  receipt jsonb NOT NULL,
  evidence_ref text NOT NULL,
  observed_at timestamptz NOT NULL,
  admission_bylaw jsonb NOT NULL,
  actor_id text NOT NULL,
  PRIMARY KEY (workspace_id, chamber_id, connection_id, external_holder_id, source_revision),
  FOREIGN KEY (workspace_id, chamber_id) REFERENCES workspace_chambers(workspace_id, id)
);

-- A human-verified affiliation can be used for a connected holding.
-- Representation still requires a separate grant on that exact holding.
CREATE OR REPLACE VIEW organization_affiliation_evidence AS
  SELECT organization_id, participant_id, evidence_ref, verified_at, revoked_at, verified_source
  FROM verified_organization_roles
  UNION ALL
  SELECT organization_id, participant_id, evidence_reference, verified_at, revoked_at, 'teamseed_invitation'
  FROM managed_organization_affiliations
  UNION ALL
  SELECT organization_id, participant_id, evidence_reference, verified_at, revoked_at, 'connected_system'
  FROM managed_organization_affiliations;
