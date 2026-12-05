CREATE TABLE membership_organizations (
  id text PRIMARY KEY,
  workspace_id text NOT NULL,
  name text NOT NULL
);

CREATE TABLE memberships (
  id text PRIMARY KEY,
  workspace_id text NOT NULL,
  participant_id text NOT NULL,
  class text NOT NULL CHECK (class IN ('employee', 'investor', 'customer', 'supplier')),
  organization_id text REFERENCES membership_organizations (id),
  state text NOT NULL CHECK (state IN ('pending', 'active', 'declined', 'revoked')),
  source text NOT NULL CHECK (source IN ('employee_system', 'platfolio', 'investor_admission')),
  revision integer NOT NULL DEFAULT 1,
  effective_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (state <> 'active' OR effective_at IS NOT NULL)
);

CREATE UNIQUE INDEX membership_organization_holder ON memberships (workspace_id, class, organization_id)
  WHERE organization_id IS NOT NULL;
CREATE UNIQUE INDEX membership_personal_holder ON memberships (workspace_id, class, participant_id)
  WHERE organization_id IS NULL;

CREATE TABLE membership_invitations (
  id text PRIMARY KEY,
  workspace_id text NOT NULL,
  email text NOT NULL,
  class text NOT NULL CHECK (class = 'investor'),
  organization_id text REFERENCES membership_organizations (id),
  issued_by text NOT NULL,
  revision integer NOT NULL DEFAULT 1,
  expires_at timestamptz NOT NULL,
  state text NOT NULL CHECK (state IN ('pending', 'accepted', 'expired', 'revoked')),
  accepted_membership_id text REFERENCES memberships (id),
  reason text,
  CHECK ((state = 'accepted') = (accepted_membership_id IS NOT NULL))
);
CREATE UNIQUE INDEX invitation_current_recipient ON membership_invitations (workspace_id, email, class, organization_id) NULLS NOT DISTINCT
  WHERE state = 'pending';

CREATE TABLE membership_decisions (
  membership_id text NOT NULL REFERENCES memberships (id),
  revision integer NOT NULL,
  actor_id text NOT NULL,
  decision text NOT NULL CHECK (decision IN ('admit', 'decline', 'revoke')),
  reason text NOT NULL,
  recorded_at timestamptz NOT NULL,
  PRIMARY KEY (membership_id, revision)
);

CREATE TABLE verified_organization_roles (
  organization_id text NOT NULL REFERENCES membership_organizations (id),
  participant_id text NOT NULL,
  evidence_ref text NOT NULL,
  verified_at timestamptz NOT NULL,
  revoked_at timestamptz,
  PRIMARY KEY (organization_id, participant_id)
);

CREATE TABLE membership_representations (
  id text PRIMARY KEY,
  membership_id text NOT NULL REFERENCES memberships (id),
  organization_id text NOT NULL,
  participant_id text NOT NULL,
  revision integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  created_by text NOT NULL,
  reason text NOT NULL,
  revoked_by text,
  revoke_reason text,
  FOREIGN KEY (organization_id, participant_id) REFERENCES verified_organization_roles (organization_id, participant_id)
);
CREATE UNIQUE INDEX representation_current_holder ON membership_representations (membership_id, participant_id) WHERE revoked_at IS NULL;
