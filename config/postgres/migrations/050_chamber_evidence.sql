ALTER TABLE governance_editions ADD COLUMN chamber_labels jsonb;
ALTER TABLE ballots ADD COLUMN chamber_labels jsonb;
ALTER TABLE proposal_arguments ADD COLUMN author_chamber_name text;
ALTER TABLE proposal_argument_comments ADD COLUMN author_chamber_name text;

-- Historical policy text and tally JSON remain untouched. These labels are additive evidence.
UPDATE governance_editions e
SET chamber_labels = (
  SELECT jsonb_agg(jsonb_build_object('class', initial.class, 'name', initial.name) ORDER BY rule.position)
  FROM jsonb_array_elements(e.content->'votingRules'->'chambers') WITH ORDINALITY AS rule(value, position)
  JOIN chamber_revisions initial ON initial.workspace_id = book.workspace_id AND initial.class = rule.value->>'class'
    AND initial.revision = 1
)
FROM governance_books book
WHERE book.id = e.document_id AND e.content->'votingRules' IS NOT NULL;

UPDATE ballots b SET chamber_labels = e.chamber_labels FROM governance_editions e
WHERE e.id = b.policy_version_id AND b.snapshot_recorded_at IS NOT NULL;

UPDATE proposal_arguments a SET author_chamber_name = initial.name
FROM proposals p JOIN chamber_revisions initial ON initial.workspace_id = p.workspace_id AND initial.revision = 1
WHERE a.proposal_id = p.id AND a.author_class = initial.class;

UPDATE proposal_argument_comments c SET author_chamber_name = initial.name
FROM proposal_argument_revisions r JOIN proposal_arguments a ON a.id = r.argument_id
JOIN proposals p ON p.id = a.proposal_id
JOIN chamber_revisions initial ON initial.workspace_id = p.workspace_id AND initial.revision = 1
WHERE c.argument_revision_id = r.id AND c.author_class = initial.class;
