CREATE TABLE knowledge_xml_backup_jobs (
  id text PRIMARY KEY,
  workspace_id text NOT NULL REFERENCES workspaces(id),
  series_id text NOT NULL REFERENCES knowledge_xml_series(id),
  requested_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  state text NOT NULL CHECK (state IN ('queued', 'creating', 'ready', 'failed')),
  started_at timestamptz,
  snapshot_id text REFERENCES knowledge_xml_snapshots(id),
  problem jsonb,
  CHECK ((state = 'ready') = (snapshot_id IS NOT NULL)),
  CHECK ((state = 'failed') = (problem IS NOT NULL))
);
CREATE INDEX knowledge_xml_backup_queue ON knowledge_xml_backup_jobs(workspace_id, requested_at, id) WHERE state IN ('queued', 'creating');

CREATE TABLE knowledge_xml_backup_recipes (
  snapshot_id text PRIMARY KEY REFERENCES knowledge_xml_snapshots(id),
  prefix_digest text NOT NULL,
  blobs jsonb NOT NULL
);

CREATE TABLE knowledge_xml_restoration (
  workspace_id text PRIMARY KEY REFERENCES workspaces(id),
  source_workspace_id text NOT NULL,
  import_id text NOT NULL REFERENCES knowledge_xml_imports(id),
  administrator_id text NOT NULL REFERENCES workspace_participants(id),
  mode text NOT NULL CHECK (mode IN ('recovery','test_copy')),
  integration_delivery_paused boolean NOT NULL DEFAULT true
);
ALTER TABLE knowledge_xml_imports ADD COLUMN bound_administrator_id text;
ALTER TABLE participant_identities ADD COLUMN restore_detached boolean NOT NULL DEFAULT false;
ALTER TABLE membership_invitations ADD COLUMN restore_detached boolean NOT NULL DEFAULT false;

ALTER TABLE participant_identities DROP CONSTRAINT participant_identities_issuer_subject_key,
  DROP CONSTRAINT participant_identities_participant_id_provider_key;
CREATE UNIQUE INDEX participant_identities_current_subject ON participant_identities(issuer,subject) WHERE NOT restore_detached;
CREATE UNIQUE INDEX participant_identities_current_provider ON participant_identities(participant_id,provider) WHERE NOT restore_detached;

UPDATE authority_grants
SET capabilities = array_append(array_append(capabilities, 'knowledge:backup_read'), 'knowledge:backup_create')
WHERE reason='Recorded founding setup' AND team_id IS NULL AND participant_id=issued_by
  AND revoked_at IS NULL AND 'authority:admin'=ANY(capabilities);
ALTER TABLE knowledge_xml_restoration ADD COLUMN identity_id text NOT NULL REFERENCES participant_identities(id);
DROP INDEX invitation_current_recipient;
CREATE UNIQUE INDEX invitation_current_recipient ON membership_invitations (workspace_id,email,class,organization_id) NULLS NOT DISTINCT
  WHERE state='pending' AND NOT restore_detached;
