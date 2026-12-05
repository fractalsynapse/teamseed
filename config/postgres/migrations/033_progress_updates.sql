ALTER TABLE strategy_measures
  ADD COLUMN actor_id text,
  ADD COLUMN sponsor_id text,
  ADD COLUMN grant_id text REFERENCES agent_grants(id);

CREATE TABLE progress_updates (
  id text PRIMARY KEY,
  document_id text NOT NULL,
  version_id text NOT NULL REFERENCES governance_adoptions(version_id),
  title text NOT NULL,
  note text NOT NULL,
  evidence jsonb NOT NULL,
  recorded_at timestamptz NOT NULL,
  actor_id text NOT NULL,
  sponsor_id text,
  grant_id text REFERENCES agent_grants(id),
  FOREIGN KEY (document_id, version_id) REFERENCES governance_editions(document_id, id)
);

CREATE INDEX progress_updates_recent ON progress_updates (recorded_at DESC, id COLLATE "C" DESC);
CREATE INDEX progress_updates_document ON progress_updates (document_id, recorded_at DESC, id COLLATE "C" DESC);
