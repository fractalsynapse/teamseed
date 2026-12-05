CREATE TABLE idempotent_writes (
  workspace_id text NOT NULL,
  actor_id text NOT NULL,
  operation_id text NOT NULL,
  target_id text NOT NULL,
  idempotency_key text NOT NULL,
  request_digest text NOT NULL,
  result jsonb NOT NULL,
  PRIMARY KEY (workspace_id, actor_id, operation_id, target_id, idempotency_key)
);
