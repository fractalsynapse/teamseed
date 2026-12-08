CREATE TABLE knowledge_exports (
  id text PRIMARY KEY,
  workspace_id text NOT NULL,
  receipt jsonb NOT NULL,
  editions jsonb NOT NULL CHECK (jsonb_array_length(editions) > 0)
);

CREATE INDEX knowledge_exports_workspace ON knowledge_exports (workspace_id, id);
