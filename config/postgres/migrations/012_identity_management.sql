ALTER TABLE participant_identities ADD COLUMN revoked_at timestamptz;
ALTER TABLE browser_sessions ADD COLUMN identity_id text REFERENCES participant_identities (id);
ALTER TABLE local_sign_in_continuations ADD COLUMN link_participant_id text;
ALTER TABLE local_sign_in_continuations ADD COLUMN link_session_proof text;

CREATE TABLE identity_link_intents (
  id text PRIMARY KEY,
  participant_id text NOT NULL,
  session_proof text NOT NULL,
  provider text NOT NULL CHECK (provider IN ('teamseed', 'platfolio')),
  expires_at timestamptz NOT NULL
);
