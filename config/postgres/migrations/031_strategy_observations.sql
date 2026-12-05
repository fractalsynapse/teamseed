ALTER TABLE strategy_measures ADD UNIQUE (document_id, id);

CREATE TABLE strategy_observations (
  id text PRIMARY KEY,
  measure_id text NOT NULL,
  document_id text NOT NULL,
  strategy_version_id text NOT NULL REFERENCES governance_adoptions(version_id),
  value text NOT NULL,
  target_at_observation text NOT NULL,
  unit text NOT NULL,
  observed_at timestamptz NOT NULL,
  recorded_at timestamptz NOT NULL,
  actor_id text NOT NULL,
  sponsor_id text,
  grant_id text REFERENCES agent_grants(id),
  evidence jsonb NOT NULL,
  FOREIGN KEY (document_id, measure_id) REFERENCES strategy_measures(document_id, id),
  FOREIGN KEY (document_id, strategy_version_id) REFERENCES governance_editions(document_id, id),
  CHECK (observed_at <= recorded_at)
);

CREATE INDEX strategy_observations_history ON strategy_observations
  (measure_id, observed_at DESC, recorded_at DESC, id COLLATE "C" DESC);
