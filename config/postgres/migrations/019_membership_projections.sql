ALTER TABLE memberships ADD COLUMN pending_since timestamptz;
UPDATE memberships SET pending_since = updated_at WHERE state = 'pending';
ALTER TABLE memberships ADD CHECK (state <> 'pending' OR pending_since IS NOT NULL);

CREATE TABLE platfolio_membership_activity (
  membership_id text PRIMARY KEY REFERENCES memberships (id),
  sync_state text NOT NULL CHECK (sync_state IN ('syncing', 'current', 'delayed', 'verification_required')),
  checked_at timestamptz NOT NULL,
  as_of timestamptz,
  snapshot jsonb,
  CHECK ((as_of IS NULL) = (snapshot IS NULL)),
  CHECK (sync_state <> 'current' OR as_of IS NOT NULL),
  CHECK (as_of <= checked_at)
);
