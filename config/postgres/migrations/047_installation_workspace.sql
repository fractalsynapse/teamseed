CREATE TABLE workspaces (
  id text PRIMARY KEY,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 240),
  public_reader_mode text NOT NULL DEFAULT 'built_in' CHECK (public_reader_mode IN ('built_in', 'external')),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0)
);

CREATE TABLE installation_workspace (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  workspace_id text NOT NULL UNIQUE REFERENCES workspaces(id)
);

INSERT INTO workspaces (id, name)
SELECT workspace_id, CASE workspace_id WHEN 'ws_fractal_synapse' THEN 'Fractal Synapse' ELSE 'Teamseed' END
FROM local_fixture_manifests;

INSERT INTO installation_workspace (workspace_id)
SELECT id FROM workspaces WHERE id = 'ws_fractal_synapse';

ALTER TABLE library_cursor_keys DROP CONSTRAINT library_cursor_keys_workspace_id_fkey,
  ADD FOREIGN KEY (workspace_id) REFERENCES workspaces(id);
ALTER TABLE cooperative_voting_policies DROP CONSTRAINT cooperative_voting_policies_workspace_id_fkey,
  ADD FOREIGN KEY (workspace_id) REFERENCES workspaces(id);

CREATE TABLE organization_settings_events (
  workspace_id text NOT NULL REFERENCES workspaces(id),
  revision integer NOT NULL CHECK (revision > 1),
  actor_id text NOT NULL,
  name text NOT NULL,
  public_reader_mode text NOT NULL CHECK (public_reader_mode IN ('built_in', 'external')),
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (workspace_id, revision)
);

CREATE TABLE workspace_participants (
  id text PRIMARY KEY,
  workspace_id text NOT NULL REFERENCES workspaces(id),
  display_name text NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 240)
);
