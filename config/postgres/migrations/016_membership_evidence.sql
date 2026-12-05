CREATE TABLE membership_request_evidence (
  membership_id text NOT NULL REFERENCES memberships (id),
  participant_id text NOT NULL,
  statement text NOT NULL,
  evidence jsonb NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (membership_id, participant_id)
);
