CREATE TABLE progress_projects (
  id text PRIMARY KEY,
  workspace_id text NOT NULL REFERENCES workspaces(id),
  title text NOT NULL,
  summary text NOT NULL,
  overview_markdown text,
  tracker_url text NOT NULL,
  team_id text,
  state text NOT NULL DEFAULT 'active' CHECK (state IN ('active', 'archived')),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  UNIQUE (workspace_id, id)
);

CREATE UNIQUE INDEX governance_books_workspace_identity ON governance_books (workspace_id, id);

CREATE TABLE strategy_project_links (
  workspace_id text NOT NULL,
  project_id text NOT NULL,
  strategy_id text NOT NULL,
  contribution text NOT NULL,
  state text NOT NULL CHECK (state IN ('linked', 'unlinked')),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  PRIMARY KEY (project_id, strategy_id),
  FOREIGN KEY (workspace_id, project_id) REFERENCES progress_projects (workspace_id, id),
  FOREIGN KEY (workspace_id, strategy_id) REFERENCES governance_books (workspace_id, id)
);

CREATE INDEX strategy_project_links_strategy ON strategy_project_links (strategy_id, project_id);

ALTER TABLE progress_updates
  ADD COLUMN project_id text REFERENCES progress_projects(id),
  ADD COLUMN project_title text,
  ADD CHECK ((project_id IS NULL) = (project_title IS NULL));

CREATE INDEX progress_updates_project_recent ON progress_updates
  (project_id, recorded_at DESC, id COLLATE "C" DESC) WHERE project_id IS NOT NULL;

-- Apply the initial founder's progress authority on upgrades as well as fresh setup.
UPDATE authority_grants
SET capabilities = capabilities || ARRAY(
  SELECT capability FROM unnest(ARRAY['progress:manage', 'progress:update']) AS capability
  WHERE NOT (capability = ANY(authority_grants.capabilities))
)
WHERE reason = 'Recorded founding setup' AND issued_by = participant_id
  AND team_id IS NULL AND revoked_at IS NULL;
