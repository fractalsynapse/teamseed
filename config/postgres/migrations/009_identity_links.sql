CREATE TABLE participant_identities (
  id text PRIMARY KEY,
  participant_id text NOT NULL,
  provider text NOT NULL CHECK (provider IN ('teamseed', 'platfolio')),
  issuer text NOT NULL,
  subject text NOT NULL,
  linked_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (issuer, subject),
  UNIQUE (participant_id, provider)
);
