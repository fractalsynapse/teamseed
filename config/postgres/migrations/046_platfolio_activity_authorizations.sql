CREATE TABLE platfolio_activity_authorizations (
  membership_id text NOT NULL REFERENCES memberships (id),
  participant_id text NOT NULL,
  authorized boolean NOT NULL,
  checked_at timestamptz NOT NULL,
  evidence_ref text NOT NULL CHECK (length(trim(evidence_ref)) > 0),
  PRIMARY KEY (membership_id, participant_id)
);

CREATE INDEX ballot_receipts_by_participant_holding ON ballot_votes
  (participant_id, membership_id, received_at DESC, id COLLATE "C");
