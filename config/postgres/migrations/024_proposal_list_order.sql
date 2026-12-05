ALTER TABLE proposals ADD COLUMN created_at timestamptz NOT NULL DEFAULT now();

UPDATE proposals p SET created_at = first_candidate.saved_at
FROM proposal_candidates first_candidate
WHERE first_candidate.proposal_id = p.id AND first_candidate.revision = 1;

CREATE INDEX proposal_workspace_recent ON proposals (workspace_id, state, created_at DESC, id COLLATE "C" DESC);
