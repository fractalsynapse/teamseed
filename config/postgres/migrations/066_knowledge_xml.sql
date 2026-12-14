CREATE TABLE knowledge_xml_series (
  id text PRIMARY KEY,
  workspace_id text NOT NULL REFERENCES workspaces(id),
  profile text NOT NULL CHECK (profile IN ('current_edition', 'historical_knowledge', 'template')),
  audience text NOT NULL CHECK (audience IN ('authenticated', 'public')),
  scope jsonb NOT NULL,
  owner_id text,
  owner_kind text CHECK (owner_kind IN ('human', 'agent')),
  head_id text,
  UNIQUE (workspace_id, id)
);

CREATE TABLE knowledge_xml_snapshots (
  id text PRIMARY KEY,
  workspace_id text NOT NULL,
  series_id text NOT NULL,
  snapshot_at timestamptz NOT NULL,
  content_digest text NOT NULL,
  sha256 text NOT NULL,
  bytes bigint NOT NULL CHECK (bytes >= 0),
  counts jsonb NOT NULL,
  pins jsonb NOT NULL,
  FOREIGN KEY (workspace_id, series_id) REFERENCES knowledge_xml_series(workspace_id, id),
  UNIQUE (series_id, id)
);

ALTER TABLE knowledge_xml_series ADD FOREIGN KEY (id, head_id) REFERENCES knowledge_xml_snapshots(series_id, id);
CREATE INDEX knowledge_xml_series_workspace_idx ON knowledge_xml_series(workspace_id, profile, id);
CREATE INDEX knowledge_xml_snapshots_series_idx ON knowledge_xml_snapshots(series_id, snapshot_at DESC, id DESC);

CREATE TABLE knowledge_xml_templates (
  id text PRIMARY KEY,
  workspace_id text NOT NULL REFERENCES workspaces(id),
  private_series_id text NOT NULL REFERENCES knowledge_xml_series(id),
  public_series_id text NOT NULL REFERENCES knowledge_xml_series(id),
  revision integer NOT NULL CHECK (revision > 0),
  draft jsonb NOT NULL,
  graph jsonb NOT NULL,
  state text NOT NULL CHECK (state IN ('private', 'published', 'withdrawn'))
);

CREATE TABLE knowledge_xml_template_reviews (
  id text PRIMARY KEY,
  template_id text NOT NULL REFERENCES knowledge_xml_templates(id),
  private_snapshot_id text NOT NULL REFERENCES knowledge_xml_snapshots(id),
  public_snapshot_id text NOT NULL REFERENCES knowledge_xml_snapshots(id),
  revision integer NOT NULL,
  expires_at timestamptz NOT NULL
);

CREATE TABLE knowledge_xml_template_releases (
  snapshot_id text PRIMARY KEY REFERENCES knowledge_xml_snapshots(id),
  template_id text NOT NULL REFERENCES knowledge_xml_templates(id),
  title text NOT NULL,
  released_at timestamptz NOT NULL,
  withdrawn_at timestamptz
);

CREATE TABLE knowledge_xml_imports (
  id text PRIMARY KEY,
  workspace_id text NOT NULL REFERENCES workspaces(id),
  owner_digest text NOT NULL,
  file_sha256 text NOT NULL,
  review jsonb NOT NULL,
  payload jsonb,
  expires_at timestamptz NOT NULL,
  receipt jsonb
);
