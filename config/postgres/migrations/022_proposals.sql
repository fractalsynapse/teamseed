CREATE TABLE proposals (
  id text PRIMARY KEY,
  workspace_id text NOT NULL,
  document_id text NOT NULL REFERENCES governance_books (id),
  base_version_id text,
  candidate_version_id text NOT NULL,
  title text NOT NULL,
  rationale text NOT NULL,
  state text NOT NULL DEFAULT 'draft' CHECK (state IN ('draft', 'in_review', 'deliberation', 'voting', 'decided')),
  created_by text NOT NULL,
  sponsor_id text,
  grant_id text,
  revision integer NOT NULL DEFAULT 1,
  ballot_id text,
  decision_id text,
  UNIQUE (id, document_id),
  FOREIGN KEY (document_id, base_version_id) REFERENCES governance_editions (document_id, id),
  FOREIGN KEY (document_id, candidate_version_id) REFERENCES governance_editions (document_id, id)
);

CREATE INDEX proposal_workspace_state ON proposals (workspace_id, state, id);
CREATE INDEX proposal_document ON proposals (document_id, id);

CREATE TABLE proposal_candidates (
  proposal_id text NOT NULL,
  document_id text NOT NULL,
  version_id text NOT NULL,
  rationale text NOT NULL,
  revision integer NOT NULL,
  actor_id text NOT NULL,
  sponsor_id text,
  grant_id text,
  saved_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (proposal_id, version_id),
  UNIQUE (proposal_id, revision),
  FOREIGN KEY (proposal_id, document_id) REFERENCES proposals (id, document_id),
  FOREIGN KEY (document_id, version_id) REFERENCES governance_editions (document_id, id)
);

CREATE TABLE proposal_review_notes (
  id text PRIMARY KEY,
  proposal_id text NOT NULL,
  candidate_version_id text NOT NULL,
  author_id text NOT NULL,
  notes text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (proposal_id, candidate_version_id) REFERENCES proposal_candidates (proposal_id, version_id)
);

CREATE INDEX proposal_notes_lookup ON proposal_review_notes (proposal_id, id);
