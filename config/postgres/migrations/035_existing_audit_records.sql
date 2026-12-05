WITH previous_events(workspace_id, event, target_kind, target_id, version_id, document_id, actor_id, sponsor_id, result, occurred_at) AS (
  SELECT p.workspace_id, 'proposal.candidate_saved', 'proposal', c.proposal_id, c.version_id, c.document_id,
    c.actor_id, c.sponsor_id, 'draft', c.saved_at
  FROM proposal_candidates c JOIN proposals p ON p.id = c.proposal_id
  UNION ALL
  SELECT b.workspace_id, 'ballot.created', 'ballot', x.id, x.candidate_version_id, x.document_id, x.created_by,
    NULL, 'prepared', x.created_at
  FROM ballots x JOIN governance_books b ON b.id = x.document_id
  UNION ALL
  SELECT b.workspace_id, 'ballot.cancelled', 'ballot', x.id, x.candidate_version_id, x.document_id, x.cancelled_by,
    NULL, 'cancelled', x.cancelled_at
  FROM ballots x JOIN governance_books b ON b.id = x.document_id WHERE x.cancelled_at IS NOT NULL
  UNION ALL
  SELECT b.workspace_id, 'ballot.finalized', 'decision', d.id, x.candidate_version_id, x.document_id, d.decided_by,
    NULL, d.outcome, d.decided_at
  FROM governance_decisions d JOIN ballots x ON x.id = d.ballot_id JOIN governance_books b ON b.id = x.document_id
  UNION ALL
  SELECT b.workspace_id, 'observation.recorded', 'observation', o.id, o.strategy_version_id, o.document_id,
    o.actor_id, o.sponsor_id, 'recorded', o.recorded_at
  FROM strategy_observations o JOIN governance_books b ON b.id = o.document_id
  UNION ALL
  SELECT b.workspace_id, 'progress_update.recorded', 'progress_update', u.id, u.version_id, u.document_id,
    u.actor_id, u.sponsor_id, 'recorded', u.recorded_at
  FROM progress_updates u JOIN governance_books b ON b.id = u.document_id
  UNION ALL
  SELECT m.workspace_id, 'membership.decided', 'membership', d.membership_id, NULL, NULL, d.actor_id,
    NULL, d.decision, d.recorded_at
  FROM membership_decisions d JOIN memberships m ON m.id = d.membership_id
  UNION ALL
  SELECT g.workspace_id, 'authority_grant.created', 'authority_grant', g.id, NULL, NULL, g.issued_by,
    NULL, 'active', g.issued_at FROM authority_grants g
  UNION ALL
  SELECT g.workspace_id, 'authority_grant.revoked', 'authority_grant', g.id, NULL, NULL, g.revoked_by,
    NULL, 'revoked', g.revoked_at FROM authority_grants g WHERE g.revoked_at IS NOT NULL
  UNION ALL
  SELECT g.workspace_id, 'agent_grant.created', 'agent_grant', g.id, NULL, NULL, g.sponsor_id,
    NULL, 'active', g.created_at FROM agent_grants g
  UNION ALL
  SELECT g.workspace_id, 'agent_grant.revoked', 'agent_grant', g.id, NULL, NULL, g.sponsor_id,
    NULL, 'revoked', g.revoked_at FROM agent_grants g WHERE g.revoked_at IS NOT NULL
)
INSERT INTO work_events (id, workspace_id, event, target_kind, target_id, version_id, document_id, actor_id, sponsor_id, result, occurred_at)
SELECT 'event_' || gen_random_uuid(), e.* FROM previous_events e
WHERE e.actor_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM work_events saved WHERE saved.workspace_id = e.workspace_id AND saved.target_kind = e.target_kind
    AND saved.target_id = e.target_id AND saved.version_id IS NOT DISTINCT FROM e.version_id
    AND (saved.event = e.event OR (e.event = 'proposal.candidate_saved' AND saved.event = 'proposal.candidate_replaced'))
);
