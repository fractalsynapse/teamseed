ALTER TABLE strategy_measures
  ADD COLUMN registered_via text CHECK (registered_via IN ('api', 'mcp'));

CREATE TABLE platfolio_account_checks (
  workspace_id text NOT NULL,
  participant_id text NOT NULL,
  sync_state text NOT NULL CHECK (sync_state IN ('syncing', 'current', 'delayed', 'verification_required')),
  checked_at timestamptz NOT NULL,
  verified_at timestamptz,
  PRIMARY KEY (workspace_id, participant_id),
  CHECK (verified_at <= checked_at)
);
