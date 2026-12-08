CREATE TABLE governance_books (
  id text PRIMARY KEY,
  workspace_id text NOT NULL,
  document_type text NOT NULL CHECK (document_type IN ('purpose','objective','goal','bylaw','strategy','policy','guide','report')),
  title text NOT NULL,
  team_id text,
  visibility text NOT NULL CHECK (visibility IN ('organization', 'team')),
  CHECK (visibility <> 'team' OR team_id IS NOT NULL)
);

CREATE INDEX governance_books_workspace ON governance_books (workspace_id, id);

CREATE TABLE governance_editions (
  id text PRIMARY KEY,
  document_id text NOT NULL REFERENCES governance_books(id),
  number integer NOT NULL CHECK (number >= 1),
  parent_version_id text,
  author_id text,
  created_at timestamptz NOT NULL,
  content jsonb NOT NULL,
  UNIQUE (document_id, number),
  UNIQUE (document_id, id),
  FOREIGN KEY (document_id, parent_version_id) REFERENCES governance_editions(document_id, id)
);

CREATE TABLE governance_adoptions (
  document_id text NOT NULL,
  version_id text PRIMARY KEY,
  decision_id text NOT NULL UNIQUE,
  effective_at timestamptz NOT NULL,
  FOREIGN KEY (document_id, version_id) REFERENCES governance_editions(document_id, id),
  UNIQUE (document_id, effective_at)
);
