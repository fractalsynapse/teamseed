CREATE TABLE workspace_chambers (
  workspace_id text NOT NULL REFERENCES workspaces(id),
  id text NOT NULL,
  class text NOT NULL CHECK (class ~ '^[a-z][a-z0-9_-]{0,63}$'),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 240),
  state text NOT NULL DEFAULT 'active' CHECK (state IN ('active', 'archived')),
  source text NOT NULL CHECK (source IN ('teamseed_invitation', 'platfolio', 'employee_system', 'investor_admission')),
  admission_mode text CHECK (admission_mode IN ('administrator_review', 'recorded_governance_decision')),
  legacy_position smallint,
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  updated_at timestamptz NOT NULL,
  PRIMARY KEY (workspace_id, class),
  UNIQUE (workspace_id, id),
  CHECK ((admission_mode IS NOT NULL) = (source IN ('teamseed_invitation', 'investor_admission')))
);

CREATE TABLE chamber_revisions (
  workspace_id text NOT NULL,
  class text NOT NULL,
  revision integer NOT NULL,
  name text NOT NULL,
  state text NOT NULL,
  admission_mode text,
  actor_id text,
  recorded_at timestamptz NOT NULL,
  PRIMARY KEY (workspace_id, class, revision),
  FOREIGN KEY (workspace_id, class) REFERENCES workspace_chambers(workspace_id, class)
);

CREATE FUNCTION initialize_legacy_chambers(workspace text) RETURNS void LANGUAGE sql AS $$
  WITH seeded AS (
    INSERT INTO workspace_chambers (workspace_id, id, class, name, source, admission_mode, legacy_position, updated_at)
    SELECT workspace, 'chamber_' || legacy.class, legacy.class, legacy.name, legacy.source, legacy.mode, legacy.position, '1970-01-01Z'
    FROM (VALUES
      ('employee', 'Employee chamber', 'employee_system', NULL, 1),
      ('customer', 'Customer chamber', 'platfolio', NULL, 2),
      ('supplier', 'Supplier chamber', 'platfolio', NULL, 3),
      ('investor', 'Investor chamber', 'investor_admission', 'administrator_review', 4)
    ) AS legacy(class, name, source, mode, position)
    ON CONFLICT (workspace_id, class) DO NOTHING
    RETURNING *
  )
  INSERT INTO chamber_revisions (workspace_id, class, revision, name, state, admission_mode, recorded_at)
  SELECT workspace_id, class, revision, name, state, admission_mode, updated_at FROM seeded
$$;

SELECT initialize_legacy_chambers(id) FROM workspaces WHERE id = 'ws_fractal_synapse';

ALTER TABLE memberships DROP CONSTRAINT memberships_class_check,
  DROP CONSTRAINT memberships_source_check,
  ADD CHECK (source IN ('employee_system', 'platfolio', 'investor_admission', 'teamseed_invitation')),
  ADD FOREIGN KEY (workspace_id, class) REFERENCES workspace_chambers(workspace_id, class);

ALTER TABLE membership_invitations DROP CONSTRAINT membership_invitations_class_check,
  ADD FOREIGN KEY (workspace_id, class) REFERENCES workspace_chambers(workspace_id, class);

ALTER TABLE ballot_seats DROP CONSTRAINT ballot_seats_class_check,
  ADD CHECK (class ~ '^[a-z][a-z0-9_-]{0,63}$');

ALTER TABLE proposal_arguments DROP CONSTRAINT proposal_arguments_author_class_check,
  ADD CHECK (author_class ~ '^[a-z][a-z0-9_-]{0,63}$');

ALTER TABLE proposal_argument_comments DROP CONSTRAINT proposal_argument_comments_author_class_check,
  ADD CHECK (author_class ~ '^[a-z][a-z0-9_-]{0,63}$');
