CREATE TABLE organization_brand_assets (
  workspace_id text NOT NULL REFERENCES workspaces(id),
  asset text NOT NULL CHECK (asset IN ('logo', 'wordmark', 'favicon')),
  digest text CHECK (digest ~ '^[0-9a-f]{64}$'),
  image bytea,
  brightness real CHECK (brightness >= 0.1 AND brightness <= 4),
  contrast real CHECK (contrast >= 0.1 AND contrast <= 4),
  CHECK ((digest IS NULL) = (image IS NULL)),
  PRIMARY KEY (workspace_id, asset)
);

CREATE TABLE organization_sign_in (
  workspace_id text PRIMARY KEY REFERENCES workspaces(id),
  heading text CHECK (char_length(heading) BETWEEN 1 AND 80),
  choices jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(choices) = 'array'),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0)
);

CREATE TABLE organization_presentation_events (
  workspace_id text NOT NULL REFERENCES workspaces(id),
  actor_id text NOT NULL,
  section text NOT NULL CHECK (section IN ('branding', 'sign_in')),
  revision integer NOT NULL,
  asset text,
  digest text,
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (workspace_id, section, revision)
);

ALTER TABLE identity_connections DROP CONSTRAINT identity_connections_provider_check,
  ADD CHECK (provider ~ '^[a-z][a-z0-9_-]{0,63}$' AND provider <> 'teamseed'),
  DROP CONSTRAINT identity_connections_state_check,
  ADD CHECK (state IN ('unconfigured', 'configured', 'verified', 'failed', 'disabled'));
ALTER TABLE participant_identities DROP CONSTRAINT participant_identities_provider_check,
  ADD CHECK (provider ~ '^[a-z][a-z0-9_-]{0,63}$');
ALTER TABLE local_sign_in_continuations DROP CONSTRAINT local_sign_in_continuations_provider_check,
  ADD CHECK (provider ~ '^[a-z][a-z0-9_-]{0,63}$');
ALTER TABLE identity_link_intents DROP CONSTRAINT identity_link_intents_provider_check,
  ADD CHECK (provider ~ '^[a-z][a-z0-9_-]{0,63}$');
