CREATE TABLE library_cursor_keys (
  workspace_id text PRIMARY KEY REFERENCES local_fixture_manifests(workspace_id),
  signing_key text NOT NULL DEFAULT (gen_random_uuid()::text || gen_random_uuid()::text)
);

INSERT INTO library_cursor_keys (workspace_id) SELECT workspace_id FROM local_fixture_manifests;
