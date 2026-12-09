ALTER TABLE work_events ADD COLUMN chamber_name text;
ALTER TABLE membership_decisions ADD COLUMN chamber_name text;

UPDATE membership_decisions event SET chamber_name = label.name
FROM memberships holding JOIN chamber_revisions label
  ON label.workspace_id = holding.workspace_id AND label.class = holding.class AND label.revision = 1
WHERE event.membership_id = holding.id;
