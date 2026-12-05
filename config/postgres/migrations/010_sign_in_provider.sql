ALTER TABLE local_sign_in_continuations ADD COLUMN provider text NOT NULL DEFAULT 'teamseed'
  CHECK (provider IN ('teamseed', 'platfolio'));
