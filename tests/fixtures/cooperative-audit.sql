\connect teamseed

CREATE SCHEMA audit_fixture AUTHORIZATION teamseed;
CREATE TABLE audit_fixture.local_fixture_manifests (workspace_id text PRIMARY KEY, manifest jsonb NOT NULL);
ALTER TABLE audit_fixture.local_fixture_manifests OWNER TO teamseed;
