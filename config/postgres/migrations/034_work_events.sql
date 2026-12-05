CREATE TABLE work_events (
  id text PRIMARY KEY,
  workspace_id text NOT NULL,
  event text NOT NULL,
  target_kind text NOT NULL,
  target_id text NOT NULL,
  version_id text,
  document_id text,
  actor_id text NOT NULL,
  sponsor_id text,
  result text NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  notice_topic text CHECK (notice_topic IN ('proposal', 'ballot', 'decision', 'publication', 'progress_update', 'membership')),
  notice_title text,
  notice_path text,
  recipient_id text,
  recipient_capability text,
  delivered_at timestamptz,
  CHECK ((notice_topic IS NULL AND notice_title IS NULL AND notice_path IS NULL)
      OR (notice_topic IS NOT NULL AND notice_title IS NOT NULL AND notice_path IS NOT NULL))
);

CREATE INDEX work_events_recent ON work_events (workspace_id, occurred_at DESC, id COLLATE "C" DESC);
CREATE INDEX work_events_pending ON work_events (occurred_at, id COLLATE "C") WHERE notice_topic IS NOT NULL AND delivered_at IS NULL;

CREATE TABLE notice_preferences (
  workspace_id text NOT NULL,
  participant_id text NOT NULL,
  enabled_topics text[] NOT NULL,
  PRIMARY KEY (workspace_id, participant_id)
);

CREATE TABLE notice_reads (
  event_id text NOT NULL REFERENCES work_events(id),
  participant_id text NOT NULL,
  read_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (event_id, participant_id)
);
