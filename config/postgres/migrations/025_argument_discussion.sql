ALTER TABLE proposal_candidates ADD COLUMN discussion_opened_at timestamptz;

UPDATE proposal_candidates c SET discussion_opened_at = c.saved_at
FROM proposals p WHERE p.id = c.proposal_id AND p.candidate_version_id = c.version_id
AND p.state IN ('deliberation', 'voting', 'decided');

CREATE TABLE proposal_arguments (
  id text PRIMARY KEY,
  proposal_id text NOT NULL,
  candidate_version_id text NOT NULL,
  position text NOT NULL CHECK (position IN ('support', 'oppose')),
  author_id text NOT NULL,
  author_class text CHECK (author_class IN ('employee', 'customer', 'supplier', 'investor')),
  created_at timestamptz NOT NULL DEFAULT now(),
  visibility text NOT NULL DEFAULT 'visible' CHECK (visibility IN ('visible', 'restricted')),
  FOREIGN KEY (proposal_id, candidate_version_id) REFERENCES proposal_candidates (proposal_id, version_id)
);

CREATE INDEX proposal_argument_list ON proposal_arguments (proposal_id, candidate_version_id, id COLLATE "C");

CREATE TABLE proposal_argument_revisions (
  id text PRIMARY KEY,
  argument_id text NOT NULL REFERENCES proposal_arguments (id),
  revision integer NOT NULL CHECK (revision > 0),
  title text NOT NULL,
  body_markdown text NOT NULL,
  evidence jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (argument_id, revision)
);

CREATE TABLE proposal_argument_moderation (
  id text PRIMARY KEY,
  argument_id text NOT NULL REFERENCES proposal_arguments (id),
  argument_revision_id text NOT NULL REFERENCES proposal_argument_revisions (id),
  actor_id text NOT NULL,
  visibility text NOT NULL CHECK (visibility IN ('visible', 'restricted')),
  reason text NOT NULL,
  recorded_at timestamptz NOT NULL
);
