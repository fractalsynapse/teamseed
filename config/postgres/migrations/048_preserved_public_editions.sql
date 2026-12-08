CREATE TABLE imported_public_editions (
  workspace_id text NOT NULL REFERENCES workspaces(id),
  id text NOT NULL,
  slug text NOT NULL,
  payload jsonb NOT NULL,
  published_at timestamptz NOT NULL,
  PRIMARY KEY (workspace_id, id),
  UNIQUE (workspace_id, slug)
);
