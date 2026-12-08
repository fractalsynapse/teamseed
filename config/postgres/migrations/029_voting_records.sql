CREATE TABLE ballots (
  id text PRIMARY KEY,
  document_id text NOT NULL,
  proposal_id text NOT NULL,
  candidate_version_id text NOT NULL,
  policy_version_id text NOT NULL REFERENCES governance_editions (id),
  opens_at timestamptz NOT NULL,
  closes_at timestamptz NOT NULL,
  effective_at_if_adopted timestamptz,
  terminal_state text CHECK (terminal_state IN ('finalized', 'cancelled')),
  snapshot_recorded_at timestamptz,
  mode text NOT NULL CHECK (mode IN ('sandbox', 'binding')),
  created_at timestamptz NOT NULL,
  created_by text NOT NULL,
  cancelled_at timestamptz,
  cancelled_by text,
  cancel_reason text,
  decision_id text,
  UNIQUE (id, proposal_id, candidate_version_id),
  FOREIGN KEY (proposal_id, document_id) REFERENCES proposals (id, document_id),
  FOREIGN KEY (proposal_id, candidate_version_id) REFERENCES proposal_candidates (proposal_id, version_id),
  CHECK (opens_at < closes_at),
  CHECK (effective_at_if_adopted IS NULL OR effective_at_if_adopted >= closes_at),
  CHECK ((terminal_state IS NOT DISTINCT FROM 'finalized') = (decision_id IS NOT NULL))
);

CREATE UNIQUE INDEX one_active_ballot_per_document ON ballots (document_id) WHERE terminal_state IS NULL;
CREATE INDEX ballots_by_document_created ON ballots (document_id, created_at DESC, id COLLATE "C" DESC);

CREATE TABLE ballot_seats (
  ballot_id text NOT NULL REFERENCES ballots (id),
  membership_id text NOT NULL REFERENCES memberships (id),
  class text NOT NULL CHECK (class IN ('employee', 'customer', 'supplier', 'investor')),
  represented_name text,
  weight numeric(27, 9) NOT NULL CHECK (weight > 0),
  PRIMARY KEY (ballot_id, membership_id)
);

CREATE TABLE ballot_participation (
  id text PRIMARY KEY,
  ballot_id text NOT NULL,
  membership_id text NOT NULL,
  participant_id text NOT NULL,
  UNIQUE (ballot_id, membership_id, participant_id),
  UNIQUE (ballot_id, membership_id, participant_id, id),
  FOREIGN KEY (ballot_id, membership_id) REFERENCES ballot_seats (ballot_id, membership_id)
);

CREATE INDEX ballot_participant_lookup ON ballot_participation (ballot_id, participant_id);

CREATE TABLE ballot_votes (
  id text PRIMARY KEY,
  ballot_id text NOT NULL,
  membership_id text NOT NULL,
  participant_id text NOT NULL,
  participation_id text NOT NULL,
  entitlement text NOT NULL,
  choice text NOT NULL CHECK (choice IN ('approve', 'reject', 'abstain')),
  received_at timestamptz NOT NULL,
  UNIQUE (ballot_id, membership_id),
  UNIQUE (ballot_id, participant_id, entitlement),
  FOREIGN KEY (ballot_id, membership_id, participant_id, participation_id)
    REFERENCES ballot_participation (ballot_id, membership_id, participant_id, id)
);

CREATE TABLE governance_decisions (
  id text PRIMARY KEY,
  ballot_id text NOT NULL UNIQUE REFERENCES ballots (id),
  outcome text NOT NULL CHECK (outcome IN ('adopted', 'rejected', 'no_quorum')),
  class_tallies jsonb NOT NULL,
  decided_at timestamptz NOT NULL,
  decided_by text NOT NULL,
  effective_at timestamptz,
  adopted_version_id text REFERENCES governance_editions (id),
  CHECK ((effective_at IS NULL) = (adopted_version_id IS NULL)),
  CHECK (effective_at IS NULL OR (effective_at >= decided_at AND outcome = 'adopted'))
);
