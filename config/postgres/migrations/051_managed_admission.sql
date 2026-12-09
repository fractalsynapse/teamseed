ALTER TABLE memberships ADD COLUMN admission_mode text CHECK (admission_mode IN ('administrator_review', 'recorded_governance_decision'));

CREATE TABLE managed_admission_evidence (
  membership_id text NOT NULL REFERENCES memberships(id),
  membership_revision integer NOT NULL,
  decision_id text NOT NULL REFERENCES governance_decisions(id),
  authorized_outcome text NOT NULL CHECK (authorized_outcome IN ('admit', 'decline')),
  verification_statement text NOT NULL,
  verified_by text NOT NULL,
  verified_at timestamptz NOT NULL,
  PRIMARY KEY (membership_id, membership_revision)
);
