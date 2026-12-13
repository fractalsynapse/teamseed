CREATE TABLE founding_voting_configurations (
  workspace_id text NOT NULL REFERENCES installation_founding(workspace_id),
  id text NOT NULL,
  number integer NOT NULL CHECK (number > 0),
  parent_id text,
  snapshot jsonb NOT NULL,
  PRIMARY KEY (workspace_id, id),
  UNIQUE (workspace_id, number),
  FOREIGN KEY (workspace_id, parent_id) REFERENCES founding_voting_configurations(workspace_id, id)
);
ALTER TABLE installation_founding
  ADD COLUMN configuration_id text,
  ADD COLUMN configuration_approval jsonb,
  ADD COLUMN redesigned boolean NOT NULL DEFAULT false,
  ADD COLUMN legacy_redesign jsonb,
  ADD FOREIGN KEY (workspace_id, configuration_id) REFERENCES founding_voting_configurations(workspace_id, id);
ALTER TABLE workspace_chambers ADD COLUMN governing_sections jsonb NOT NULL DEFAULT '[]';
ALTER TABLE founding_ratifications
  ADD COLUMN source_configuration_id text,
  ADD FOREIGN KEY (workspace_id, source_configuration_id) REFERENCES founding_voting_configurations(workspace_id, id);
