ALTER TABLE membership_invitations
  ADD COLUMN chamber_name text,
  ADD COLUMN affiliation_evidence text,
  ADD COLUMN account_setup text CHECK (account_setup IN ('existing_account','pending','sent','needs_review')),
  ADD COLUMN enrollment_subject text;

CREATE TABLE bundled_verified_addresses (
  identity_id text PRIMARY KEY REFERENCES participant_identities(id),
  workspace_id text NOT NULL REFERENCES workspaces(id),
  email text NOT NULL,
  verified_at timestamptz NOT NULL
);

CREATE INDEX bundled_address_lookup ON bundled_verified_addresses(workspace_id, email);

CREATE TABLE managed_organization_affiliations (
  organization_id text NOT NULL REFERENCES membership_organizations(id),
  participant_id text NOT NULL,
  evidence_reference text NOT NULL,
  verified_by text NOT NULL,
  verified_at timestamptz NOT NULL,
  revoked_at timestamptz,
  PRIMARY KEY (organization_id, participant_id)
);

CREATE TABLE invitation_account_deliveries (
  invitation_id text PRIMARY KEY REFERENCES membership_invitations(id),
  revision integer NOT NULL CHECK (revision > 0),
  status text NOT NULL CHECK (status IN ('queued', 'dispatching', 'complete', 'needs_review')),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

UPDATE membership_invitations i SET chamber_name = c.name
FROM workspace_chambers c WHERE c.workspace_id = i.workspace_id AND c.class = i.class;

CREATE VIEW organization_affiliation_evidence AS
  SELECT organization_id, participant_id, evidence_ref, verified_at, revoked_at, verified_source
  FROM verified_organization_roles
  UNION ALL
  SELECT organization_id, participant_id, evidence_reference, verified_at, revoked_at, 'teamseed_invitation'
  FROM managed_organization_affiliations;
