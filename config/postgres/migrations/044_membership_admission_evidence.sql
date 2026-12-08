CREATE TABLE membership_admission_evidence (
  membership_id text PRIMARY KEY REFERENCES memberships (id),
  decision_id text NOT NULL REFERENCES governance_decisions (id),
  verified_by text NOT NULL,
  verified_at timestamptz NOT NULL
);
