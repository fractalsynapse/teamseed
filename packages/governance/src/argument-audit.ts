import type { Principal } from '../../access/src/principal.ts';
import { membershipPage, type PageInput } from '../../access/src/membership/records.ts';
import { readBooks } from '../../knowledge/src/books.ts';
import { scopedCapability } from '../../access/src/authority.ts';
import type { WorkEvent } from '../../runtime/src/work-events.ts';
import { canWriteProposal, selectProposals, type Executor, type ProposalRow } from './proposal-records.ts';
import { auditLabels } from './audit-labels.ts';

export type AuditRow = { id: string; target_kind: WorkEvent['target']['kind'] | 'argument' | 'argument_comment'; target_id: string; version_id: string | null;
  actor_id: string; sponsor_id: string | null; event: string; result: string; recorded_at: Date; reason: string | null;
  document_id: string | null; proposal: ProposalRow | null; label: string | null; restricted: boolean;
  target_participant: string | null; target_sponsor: string | null; target_team: string | null };

export async function listAuditEvents(db: Executor, actor: Principal, input: PageInput) {
  const books = await readBooks(db, actor, new Date());
  const bookIds = [...books.books.values()].filter((book) => canWriteProposal(actor, book, 'audit:read')).map(({ id }) => id);
  const publicationScope = scopedCapability(actor, 'audit:read', null);
  return membershipPage(db, actor, input, ['audit', bookIds, publicationScope], async (after, limit) => {
    const { rows } = await db.query<AuditRow>(`WITH moderation AS (
        SELECT id, 'argument' AS target_kind, argument_id AS target_id, argument_revision_id, actor_id, visibility, reason, recorded_at
        FROM proposal_argument_moderation
        UNION ALL SELECT id, 'argument_comment', comment_id, argument_revision_id, actor_id, visibility, reason, recorded_at
        FROM proposal_argument_thread_moderation
      ), events AS (
        SELECT m.id, m.target_kind, m.target_id, m.argument_revision_id AS version_id, m.actor_id, NULL::text AS sponsor_id, m.recorded_at, m.reason,
          m.target_kind || '.visibility_changed' AS event, m.visibility AS result, p.document_id, p.id AS proposal_id,
          r.title AS argument_title, a.visibility = 'restricted' AS restricted
        FROM moderation m JOIN proposal_argument_revisions r ON r.id = m.argument_revision_id
        JOIN proposal_arguments a ON a.id = r.argument_id JOIN proposals p ON p.id = a.proposal_id
        WHERE p.workspace_id = $1 AND p.document_id = ANY($2::text[])
        UNION ALL
        SELECT e.id, 'publication', p.id, p.version_id, e.actor_id, NULL, e.recorded_at, e.reason, 'publication.' || e.operation, e.operation,
          NULL, NULL, NULL, false
        FROM publication_audit e JOIN publications p ON p.id = e.publication_id WHERE p.workspace_id = $1 AND $5::boolean
        UNION ALL
        SELECT id, target_kind, target_id, version_id, actor_id, sponsor_id, occurred_at, NULL, event, result,
          document_id, CASE WHEN target_kind = 'proposal' THEN target_id END, NULL, false
        FROM work_events WHERE workspace_id = $1 AND target_kind <> 'publication'
        AND (document_id = ANY($2::text[]) OR (document_id IS NULL AND $5::boolean))
      ), recent AS (
        SELECT e.* FROM events e LEFT JOIN events previous ON previous.id = $3
        WHERE (previous.id IS NULL OR (e.recorded_at, e.id COLLATE "C") < (previous.recorded_at, previous.id COLLATE "C"))
        ORDER BY e.recorded_at DESC, e.id COLLATE "C" DESC LIMIT $4
      ) SELECT e.*, to_jsonb(pr) AS proposal,
        COALESCE(e.argument_title, NULLIF(concat_ws(' · ', pub.payload->'edition'->>'title',
          CASE WHEN pub.payload->'edition'->>'editionNumber' IS NOT NULL THEN 'Edition ' || (pub.payload->'edition'->>'editionNumber') END), ''),
          measure.title, observed_measure.title, report.title, holder.name, agent.agent_id,
          CASE WHEN connection.provider = 'platfolio' THEN 'Platfolio' END) AS label,
        COALESCE(membership.participant_id, authority.participant_id) AS target_participant,
        agent.sponsor_id AS target_sponsor, authority.team_id AS target_team
      FROM recent e
      LEFT JOIN (${selectProposals}) pr ON pr.id = e.proposal_id AND pr.workspace_id = $1
      LEFT JOIN publications pub ON e.target_kind = 'publication' AND pub.id = e.target_id AND pub.workspace_id = $1
      LEFT JOIN strategy_measures measure ON e.target_kind = 'measure' AND measure.id = e.target_id AND measure.document_id = e.document_id
      LEFT JOIN strategy_observations observation ON e.target_kind = 'observation' AND observation.id = e.target_id
        AND observation.document_id = e.document_id AND observation.strategy_version_id = e.version_id
      LEFT JOIN strategy_measures observed_measure ON observed_measure.id = observation.measure_id
      LEFT JOIN progress_updates report ON e.target_kind = 'progress_update' AND report.id = e.target_id
        AND report.document_id = e.document_id AND report.version_id = e.version_id
      LEFT JOIN memberships membership ON e.target_kind = 'membership' AND membership.id = e.target_id AND membership.workspace_id = $1
      LEFT JOIN membership_organizations holder ON holder.id = membership.organization_id AND holder.workspace_id = $1
      LEFT JOIN authority_grants authority ON e.target_kind = 'authority_grant' AND authority.id = e.target_id AND authority.workspace_id = $1
      LEFT JOIN agent_grants agent ON e.target_kind = 'agent_grant' AND agent.id = e.target_id AND agent.workspace_id = $1
      LEFT JOIN identity_connections connection ON e.target_kind = 'identity_connection' AND connection.id = e.target_id AND connection.workspace_id = $1
      ORDER BY e.recorded_at DESC, e.id COLLATE "C" DESC`, [actor.workspaceId, bookIds, after, limit, publicationScope]);
    return rows.map((row) => ({ id: row.id, event: row.event, result: row.result,
      target: { kind: row.target_kind, id: row.target_id, ...(row.version_id ? { versionId: row.version_id } : {}) },
      actorId: row.actor_id, ...(row.reason ? { reason: row.reason } : {}),
      onBehalfOfId: row.sponsor_id, occurredAt: row.recorded_at.toISOString(), ...auditLabels(actor, books, row) }));
  });
}
