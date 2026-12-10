ALTER TABLE strategy_project_links ADD COLUMN linked_at timestamptz;

-- Recover the start of each current link from its last uninterrupted run of linked events.
WITH ordered AS (
  SELECT workspace_id, target_id AS project_id, document_id AS strategy_id, result, occurred_at,
    row_number() OVER (
      PARTITION BY workspace_id, target_id, document_id ORDER BY occurred_at DESC, id COLLATE "C" DESC
    ) AS position
  FROM work_events
  WHERE event = 'project.strategy_link_saved' AND target_kind = 'project' AND document_id IS NOT NULL
), runs AS (
  SELECT *, min(position) FILTER (WHERE result = 'unlinked') OVER (
    PARTITION BY workspace_id, project_id, strategy_id
  ) AS last_unlink
  FROM ordered
), starts AS (
  SELECT workspace_id, project_id, strategy_id, min(occurred_at) AS linked_at
  FROM runs
  WHERE result = 'linked' AND (last_unlink IS NULL OR position < last_unlink)
  GROUP BY workspace_id, project_id, strategy_id
)
UPDATE strategy_project_links link SET linked_at = starts.linked_at
FROM starts
WHERE link.state = 'linked' AND (link.workspace_id, link.project_id, link.strategy_id) =
  (starts.workspace_id, starts.project_id, starts.strategy_id);
