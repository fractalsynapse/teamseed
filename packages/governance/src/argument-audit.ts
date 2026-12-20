import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Principal } from '../../access/src/principal.ts';
import { membershipPageErrors, type PageInput } from '../../access/src/membership/records.ts';
import { readBooks, type BookSnapshot } from '../../knowledge/src/books.ts';
import { scopedCapability } from '../../access/src/authority.ts';
import type { WorkEvent } from '../../runtime/src/work-events.ts';
import { getProposal, canWriteProposal, selectProposals, type Executor, type ProposalRow } from './proposal-records.ts';
import { auditLabels } from './audit-labels.ts';
import { readVisibleArgument, type Visibility } from './argument-records.ts';
import { OperationProblem } from '../../runtime/src/problem.ts';

export type AuditRow = { id: string; target_kind: WorkEvent['target']['kind'] | 'argument' | 'argument_comment'; target_id: string; version_id: string | null;
  actor_id: string; actor_name: string | null; sponsor_id: string | null; sponsor_name: string | null;
  event: string; result: string; recorded_at: Date; reason: string | null;
  document_id: string | null; proposal: ProposalRow | null; label: string | null; restricted: boolean;
  target_participant: string | null; target_participant_name: string | null; target_sponsor: string | null; target_team: string | null;
  publication_slug: string | null; publication_withdrawn: boolean; chamber_name: string | null;
  argument_id: string | null; candidate_version_id: string | null; previous_visibility: Visibility | null; discussion_opened: boolean };
type AuditFilter = PageInput & { proposalId?: string; candidateVersionId?: string; argumentId?: string };

async function canFilterAudit(publishing: Pick<PublishingDataAccess, 'readProjection' | 'versions'>, db: Executor, actor: Principal, input: AuditFilter, books: BookSnapshot, documentIds: string[]) {
  try {
    if (input.proposalId) {
      const { proposal } = await getProposal(publishing, db, actor, input.proposalId, input.candidateVersionId);
      const book = books.books.get(proposal.documentId);
      return Boolean(book && documentIds.includes(book.id) && canWriteProposal(actor, book, 'proposals:read'));
    }
    if (input.argumentId) {
      const { rows: [row] } = await db.query<{ proposal_id: string }>(`
        SELECT a.proposal_id FROM proposal_arguments a JOIN proposals p ON p.id = a.proposal_id
        WHERE a.id = $1 AND p.workspace_id = $2 AND p.document_id = ANY($3::text[])`, [input.argumentId, actor.workspaceId, documentIds]);
      if (!row) return false;
      const { book, row: argument } = await readVisibleArgument(publishing, db, actor, row.proposal_id, input.argumentId);
      return books.exact(book.id, argument.candidate_version_id) !== undefined;
    }
    return true;
  } catch (error) {
    if (error instanceof OperationProblem && error.status === 404) return false;
    throw error;
  }
}

export async function listAuditEvents(publishing: Pick<PublishingDataAccess, 'readProjection' | 'versions' | 'workspaces'>, db: Executor, actor: Principal, input: AuditFilter) {
  const { proposalId, candidateVersionId, argumentId } = input;
  if ((candidateVersionId && !proposalId) || (argumentId && proposalId))
    throw new OperationProblem(400, 'invalid_request', 'Choose a proposal and optional candidate, or one argument.');
  const books = await readBooks(publishing, db, actor, new Date());
  const bookIds = [...books.books.values()].filter((book) => canWriteProposal(actor, book, 'audit:read')).map(({ id }) => id);
  const publicationScope = scopedCapability(actor, 'audit:read', null);
  const scope = ['audit', bookIds, publicationScope, proposalId ?? null, candidateVersionId ?? null, argumentId ?? null];
  return publishing.workspaces.pageWorkspaceRecords(db, actor, input, scope, membershipPageErrors, async (after, limit) => {
    if (!await canFilterAudit(publishing, db, actor, input, books, bookIds)) return [];
    const { rows } = await db.query<AuditRow>(`WITH moderation AS (
        SELECT id, 'argument' AS target_kind, argument_id AS target_id, argument_revision_id, actor_id, visibility, reason, recorded_at, previous_visibility
        FROM proposal_argument_moderation
        UNION ALL SELECT id, 'argument_comment', comment_id, argument_revision_id, actor_id, visibility, reason, recorded_at, previous_visibility
        FROM proposal_argument_thread_moderation
      ), events AS (
        SELECT m.id, m.target_kind, m.target_id, m.argument_revision_id AS version_id, m.actor_id, NULL::text AS sponsor_id, m.recorded_at, m.reason,
          m.target_kind || '.visibility_changed' AS event, m.visibility AS result, p.document_id, p.id AS proposal_id,
          r.title AS argument_title, a.visibility = 'restricted' AS restricted,
          a.id AS argument_id, a.candidate_version_id, m.previous_visibility, c.discussion_opened_at IS NOT NULL AS discussion_opened,
          CASE WHEN m.target_kind = 'argument_comment' THEN comment.author_chamber_name ELSE a.author_chamber_name END AS chamber_name
        FROM moderation m JOIN proposal_argument_revisions r ON r.id = m.argument_revision_id
        JOIN proposal_arguments a ON a.id = r.argument_id JOIN proposals p ON p.id = a.proposal_id
        JOIN proposal_candidates c ON c.proposal_id = p.id AND c.version_id = a.candidate_version_id
        LEFT JOIN proposal_argument_comments comment ON m.target_kind = 'argument_comment' AND comment.id = m.target_id
        WHERE p.workspace_id = $1 AND p.document_id = ANY($2::text[])
        UNION ALL
        SELECT e.id, 'publication', p.id, p.version_id, e.actor_id, NULL, e.recorded_at, e.reason, 'publication.' || e.operation, e.operation,
          NULL, NULL, NULL, false, NULL, NULL, NULL, false, NULL
        FROM ${publishing.readProjection('releaseAudit')} e JOIN ${publishing.readProjection('release')} p ON p.id = e.publication_id WHERE p.workspace_id = $1 AND $5::boolean
        UNION ALL
        SELECT w.id, w.target_kind, w.target_id, w.version_id, w.actor_id, w.sponsor_id, w.occurred_at, NULL, w.event, w.result,
          w.document_id, CASE WHEN w.target_kind = 'proposal' THEN w.target_id ELSE b.proposal_id END, NULL, false,
          NULL, CASE WHEN w.target_kind IN ('proposal','ballot','decision') THEN w.version_id END, NULL, false, w.chamber_name
        FROM work_events w
        LEFT JOIN governance_decisions d ON w.target_kind = 'decision' AND d.id = w.target_id
        LEFT JOIN ballots b ON b.id = (CASE WHEN w.target_kind = 'ballot' THEN w.target_id ELSE d.ballot_id END)
        WHERE w.workspace_id = $1 AND w.target_kind NOT IN ('publication', 'project')
        AND (w.document_id = ANY($2::text[]) OR (w.document_id IS NULL AND $5::boolean))
      ), recent AS (
        SELECT e.* FROM events e LEFT JOIN events previous ON previous.id = $3
        WHERE (previous.id IS NULL OR (e.recorded_at, e.id COLLATE "C") < (previous.recorded_at, previous.id COLLATE "C"))
          AND ($6::text IS NULL OR e.proposal_id = $6)
          AND ($7::text IS NULL OR (e.target_kind = 'proposal' AND e.version_id = $7 AND
            (e.event IN ('proposal.candidate_saved','proposal.candidate_replaced') OR (e.event = 'proposal.review_stage_changed' AND e.result = 'in_review'))))
          AND ($8::text IS NULL OR e.argument_id = $8)
        ORDER BY e.recorded_at DESC, e.id COLLATE "C" DESC LIMIT $4
      ) SELECT e.*, to_jsonb(pr) AS proposal,
        COALESCE(e.argument_title, NULLIF(concat_ws(' · ', pub.payload->'edition'->>'title',
          CASE WHEN pub.payload->'edition'->>'editionNumber' IS NOT NULL THEN 'Edition ' || (pub.payload->'edition'->>'editionNumber') END), ''),
          measure.title, observed_measure.title, report.title, holder.name, agent.agent_id,
          CASE WHEN connection.provider = 'platfolio' THEN 'Platfolio' END) AS label,
        COALESCE(membership.participant_id, authority.participant_id) AS target_participant,
        author.display_name AS actor_name, sponsor.display_name AS sponsor_name, target_person.display_name AS target_participant_name,
        agent.sponsor_id AS target_sponsor, authority.team_id AS target_team,
        pub.slug AS publication_slug, pub.withdrawn_at IS NOT NULL AS publication_withdrawn
      FROM recent e
      LEFT JOIN (${selectProposals}) pr ON pr.id = e.proposal_id AND pr.workspace_id = $1
      LEFT JOIN ${publishing.readProjection('release')} pub ON e.target_kind = 'publication' AND pub.id = e.target_id AND pub.workspace_id = $1
      LEFT JOIN strategy_measures measure ON e.target_kind = 'measure' AND measure.id = e.target_id AND measure.document_id = e.document_id
      LEFT JOIN strategy_observations observation ON e.target_kind = 'observation' AND observation.id = e.target_id
        AND observation.document_id = e.document_id AND observation.strategy_version_id = e.version_id
      LEFT JOIN strategy_measures observed_measure ON observed_measure.id = observation.measure_id
      LEFT JOIN progress_updates report ON e.target_kind = 'progress_update' AND report.id = e.target_id
        AND report.document_id = e.document_id AND report.version_id = e.version_id
      LEFT JOIN memberships membership ON e.target_kind = 'membership' AND membership.id = e.target_id AND membership.workspace_id = $1
      LEFT JOIN membership_organizations holder ON holder.id = membership.organization_id AND holder.workspace_id = $1
      LEFT JOIN ${publishing.readProjection('authorityGrantDirectory')} authority ON e.target_kind = 'authority_grant' AND authority.id = e.target_id AND authority.workspace_id = $1
      LEFT JOIN ${publishing.readProjection('agentGrantDirectory')} agent ON e.target_kind = 'agent_grant' AND agent.id = e.target_id AND agent.workspace_id = $1
      LEFT JOIN ${publishing.readProjection('identityConnectionDirectory')} connection ON e.target_kind = 'identity_connection' AND connection.id = e.target_id AND connection.workspace_id = $1
      LEFT JOIN ${publishing.readProjection('participantDirectory')} author ON author.id = e.actor_id AND author.workspace_id = $1
      LEFT JOIN edition_evidence evidence ON evidence.version_id = e.id
      LEFT JOIN ${publishing.readProjection('participantDirectory')} sponsor ON sponsor.id = evidence.sponsor_id AND sponsor.workspace_id = $1
      LEFT JOIN ${publishing.readProjection('participantDirectory')} target_person ON target_person.id = COALESCE(membership.participant_id, authority.participant_id)
        AND target_person.workspace_id = $1
      ORDER BY e.recorded_at DESC, e.id COLLATE "C" DESC`,
    [actor.workspaceId, bookIds, after, limit, publicationScope, proposalId ?? null, candidateVersionId ?? null, argumentId ?? null]);
    return rows.map((row) => {
      const document = row.document_id ? books.books.get(row.document_id) : undefined;
      const mayReadChamber = !row.argument_id || (document && canWriteProposal(actor, document, 'arguments:moderate'));
      return { id: row.id, event: row.event, result: row.result,
      target: { kind: row.target_kind, id: row.target_id, ...(row.version_id ? { versionId: row.version_id } : {}) },
      actorId: row.actor_id, ...(row.reason ? { reason: row.reason } : {}),
      onBehalfOfId: row.sponsor_id, occurredAt: row.recorded_at.toISOString(),
      ...(row.chamber_name && mayReadChamber && { chamberName: row.chamber_name }),
      ...(row.previous_visibility && { previousVisibility: row.previous_visibility }), ...auditLabels(actor, books, row) };
    });
  });
}
