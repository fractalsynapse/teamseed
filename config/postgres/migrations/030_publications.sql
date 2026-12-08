CREATE TABLE publication_series (
  workspace_id text NOT NULL,
  slug text NOT NULL,
  source_kind text NOT NULL CHECK (source_kind IN ('document', 'decision')),
  source_id text NOT NULL,
  PRIMARY KEY (workspace_id, slug),
  UNIQUE (workspace_id, source_kind, source_id)
);

CREATE TABLE publication_previews (
  id text PRIMARY KEY,
  workspace_id text NOT NULL,
  creator_id text NOT NULL,
  preview jsonb NOT NULL,
  expires_at timestamptz NOT NULL
);

CREATE TABLE publications (
  id text PRIMARY KEY,
  workspace_id text NOT NULL,
  slug text NOT NULL,
  version_id text,
  publication_sequence bigint GENERATED ALWAYS AS IDENTITY,
  preview_id text NOT NULL UNIQUE REFERENCES publication_previews(id),
  payload jsonb NOT NULL,
  created_at timestamptz NOT NULL,
  withdrawn_at timestamptz,
  FOREIGN KEY (workspace_id, slug) REFERENCES publication_series(workspace_id, slug),
  UNIQUE NULLS NOT DISTINCT (workspace_id, slug, version_id)
);

CREATE INDEX publications_latest ON publications (workspace_id, slug, publication_sequence DESC);

CREATE TABLE publication_audit (
  id text PRIMARY KEY,
  publication_id text NOT NULL REFERENCES publications(id),
  operation text NOT NULL CHECK (operation IN ('published', 'withdrawn')),
  actor_id text NOT NULL,
  reason text,
  recorded_at timestamptz NOT NULL,
  UNIQUE (publication_id, operation),
  CHECK ((operation = 'withdrawn') = (reason IS NOT NULL))
);
