ALTER TABLE proposal_arguments ADD COLUMN anchor jsonb;

CREATE TABLE proposal_argument_upvotes (
  argument_revision_id text NOT NULL REFERENCES proposal_argument_revisions (id),
  participant_id text NOT NULL,
  PRIMARY KEY (argument_revision_id, participant_id)
);
