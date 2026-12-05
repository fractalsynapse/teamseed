CREATE TABLE proposal_argument_comments (
  id text PRIMARY KEY,
  argument_revision_id text NOT NULL REFERENCES proposal_argument_revisions (id),
  parent_id text,
  root_id text NOT NULL,
  author_id text NOT NULL,
  author_class text CHECK (author_class IN ('employee', 'customer', 'supplier', 'investor')),
  body_markdown text NOT NULL,
  anchor jsonb,
  visibility text NOT NULL DEFAULT 'visible' CHECK (visibility IN ('visible', 'restricted')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (argument_revision_id, id),
  FOREIGN KEY (argument_revision_id, parent_id) REFERENCES proposal_argument_comments (argument_revision_id, id),
  FOREIGN KEY (argument_revision_id, root_id) REFERENCES proposal_argument_comments (argument_revision_id, id),
  CHECK ((parent_id IS NULL) = (root_id = id)),
  CHECK (parent_id IS NULL OR (anchor IS NULL AND visibility = 'visible'))
);

CREATE INDEX proposal_argument_comments_list ON proposal_argument_comments
  (argument_revision_id, parent_id, created_at, id COLLATE "C");

CREATE TABLE proposal_argument_thread_moderation (
  id text PRIMARY KEY,
  argument_revision_id text NOT NULL,
  comment_id text NOT NULL,
  actor_id text NOT NULL,
  visibility text NOT NULL CHECK (visibility IN ('visible', 'restricted')),
  reason text NOT NULL,
  recorded_at timestamptz NOT NULL,
  FOREIGN KEY (argument_revision_id, comment_id) REFERENCES proposal_argument_comments (argument_revision_id, id)
);
