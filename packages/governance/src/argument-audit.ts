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

async function canFilterAudit(publishing: Pick<PublishingDataAccess, 'versions'>, db: Executor, actor: Principal, input: AuditFilter, books: BookSnapshot, documentIds: string[]) {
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

export async function listAuditEvents(publishing: Pick<PublishingDataAccess, 'versions' | 'workspaces' | 'releaseAudit' | 'capabilityGrants' | 'sponsoredGrants' | 'identityConnections'>, db: Executor, actor: Principal, input: AuditFilter) {
  const { proposalId, candidateVersionId, argumentId } = input;
  if ((candidateVersionId && !proposalId) || (argumentId && proposalId))
    throw new OperationProblem(400, 'invalid_request', 'Choose a proposal and optional candidate, or one argument.');
  const books = await readBooks(publishing, db, actor, new Date());
  const bookIds = [...books.books.values()].filter((book) => canWriteProposal(actor, book, 'audit:read')).map(({ id }) => id);
  const publicationScope = scopedCapability(actor, 'audit:read', null);
  const scope = ['audit', bookIds, publicationScope, proposalId ?? null, candidateVersionId ?? null, argumentId ?? null];
  return publishing.workspaces.pageWorkspaceRecords(db, actor, input, scope, membershipPageErrors, async (after, limit) => {
    if (!await canFilterAudit(publishing, db, actor, input, books, bookIds)) return [];
    const events = `WITH moderation AS (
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
        SELECT w.id, w.target_kind, w.target_id, w.version_id, w.actor_id, w.sponsor_id, w.occurred_at, NULL, w.event, w.result,
          w.document_id, CASE WHEN w.target_kind = 'proposal' THEN w.target_id ELSE b.proposal_id END, NULL, false,
          NULL, CASE WHEN w.target_kind IN ('proposal','ballot','decision') THEN w.version_id END, NULL, false, w.chamber_name
        FROM work_events w
        LEFT JOIN governance_decisions d ON w.target_kind = 'decision' AND d.id = w.target_id
        LEFT JOIN ballots b ON b.id = (CASE WHEN w.target_kind = 'ballot' THEN w.target_id ELSE d.ballot_id END)
        WHERE w.workspace_id = $1 AND w.target_kind NOT IN ('publication', 'project')
        AND (w.document_id = ANY($2::text[]) OR (w.document_id IS NULL AND $3::boolean))
      )`;
    const workspace = actor.workspaceId;
    const parameters = [workspace, bookIds, publicationScope];
    const includeReleases = publicationScope && !proposalId && !candidateVersionId && !argumentId;
    let position: string | undefined;
    if (after) {
      const [local, release] = await Promise.all([
        db.query<{ time: string }>(events + ' SELECT recorded_at::text AS time FROM events WHERE id=$4', [...parameters, after]),
        includeReleases ? publishing.releaseAudit.position(db, workspace, after) : undefined,
      ]);
      position = local.rows[0]?.time ?? release;
    }
    type LocalRow = Omit<AuditRow, 'actor_name' | 'target_participant_name' | 'target_sponsor' | 'target_team' | 'publication_slug' | 'publication_withdrawn' | 'sponsor_name'> & {
      sort_time: string; label_sponsor: string | null;
    };
    const [{ rows: localRows }, releases] = await Promise.all([
      db.query<LocalRow>(events + `, recent AS (
        SELECT e.* FROM events e
        WHERE ($4::timestamptz IS NULL OR (e.recorded_at, e.id COLLATE "C") < ($4, $5 COLLATE "C"))
          AND ($7::text IS NULL OR e.proposal_id = $7)
          AND ($8::text IS NULL OR (e.target_kind = 'proposal' AND e.version_id = $8 AND
            (e.event IN ('proposal.candidate_saved','proposal.candidate_replaced') OR (e.event = 'proposal.review_stage_changed' AND e.result = 'in_review'))))
          AND ($9::text IS NULL OR e.argument_id = $9)
        ORDER BY e.recorded_at DESC, e.id COLLATE "C" DESC LIMIT $6
      ) SELECT e.*, to_jsonb(pr) AS proposal, (extract(epoch FROM e.recorded_at) * 1000000)::bigint::text AS sort_time,
        COALESCE(e.argument_title, measure.title, observed_measure.title, report.title, holder.name) AS label,
        membership.participant_id AS target_participant, evidence.sponsor_id AS label_sponsor
      FROM recent e
      LEFT JOIN (${selectProposals}) pr ON pr.id = e.proposal_id AND pr.workspace_id = $1
      LEFT JOIN strategy_measures measure ON e.target_kind = 'measure' AND measure.id = e.target_id AND measure.document_id = e.document_id
      LEFT JOIN strategy_observations observation ON e.target_kind = 'observation' AND observation.id = e.target_id
        AND observation.document_id = e.document_id AND observation.strategy_version_id = e.version_id
      LEFT JOIN strategy_measures observed_measure ON observed_measure.id = observation.measure_id
      LEFT JOIN progress_updates report ON e.target_kind = 'progress_update' AND report.id = e.target_id
        AND report.document_id = e.document_id AND report.version_id = e.version_id
      LEFT JOIN memberships membership ON e.target_kind = 'membership' AND membership.id = e.target_id AND membership.workspace_id = $1
      LEFT JOIN membership_organizations holder ON holder.id = membership.organization_id AND holder.workspace_id = $1
      LEFT JOIN edition_evidence evidence ON evidence.version_id = e.id
      ORDER BY e.recorded_at DESC, e.id COLLATE "C" DESC`,
      [...parameters, position ?? null, after || null, limit, proposalId ?? null, candidateVersionId ?? null, argumentId ?? null]),
      includeReleases ? publishing.releaseAudit.page(db, workspace, limit, position ? { id: after, time: position } : undefined) : [],
    ]);
    type Event = Omit<AuditRow, 'actor_name' | 'sponsor_name' | 'target_participant_name'> & { sort_time: string; label_sponsor: string | null };
    const eventsPage = [
      ...localRows.map(row => ({ ...row, target_sponsor: null, target_team: null, publication_slug: null, publication_withdrawn: false })),
      ...releases.map((row): Event => ({
        id: row.id, event: 'publication.' + row.operation, result: row.operation, target_kind: 'publication',
        target_id: row.publication_id, version_id: row.version_id, actor_id: row.actor_id, reason: row.reason,
        sort_time: row.sort_time, recorded_at: row.recorded_at, publication_slug: row.slug, publication_withdrawn: row.withdrawn,
        label: row.title, restricted: false, document_id: null, proposal: null, sponsor_id: null, label_sponsor: null,
        target_participant: null, target_sponsor: null, target_team: null, chamber_name: null,
        argument_id: null, candidate_version_id: null, previous_visibility: null, discussion_opened: false,
      })),
    ].sort((left, right) => {
      const a = BigInt(left.sort_time), b = BigInt(right.sort_time);
      return a === b ? Buffer.compare(Buffer.from(right.id), Buffer.from(left.id)) : a > b ? -1 : 1;
    }).slice(0, limit);
    const ids = (kind: AuditRow['target_kind']) => eventsPage.filter(row => row.target_kind === kind).map(row => row.target_id);
    const [grants, agents, connections] = await Promise.all([
      publishing.capabilityGrants.directory(db, workspace, ids('authority_grant')),
      publishing.sponsoredGrants.directory(db, workspace, ids('agent_grant')),
      publishing.identityConnections.directory(db, workspace, ids('identity_connection')),
    ]);
    const names = await publishing.workspaces.participantDisplayNames(db, workspace, [
      ...eventsPage.flatMap(row => [row.actor_id, row.label_sponsor, row.target_participant].filter((id): id is string => Boolean(id))),
      ...[...grants.values()].map(row => row.participant_id),
    ]);
    const rows: AuditRow[] = eventsPage.map(row => {
      const grant = row.target_kind === 'authority_grant' ? grants.get(row.target_id) : undefined;
      const agent = row.target_kind === 'agent_grant' ? agents.get(row.target_id) : undefined;
      const connection = row.target_kind === 'identity_connection' ? connections.get(row.target_id) : undefined;
      const participant = row.target_participant ?? grant?.participant_id ?? null;
      return { ...row, label: row.label ?? agent?.agent_id ?? (connection?.provider === 'platfolio' ? 'Platfolio' : null),
        target_sponsor: agent?.sponsor_id ?? null, target_team: grant?.team_id ?? null,
        actor_name: names.get(row.actor_id) ?? null, sponsor_name: names.get(row.label_sponsor ?? '') ?? null,
        target_participant: participant, target_participant_name: names.get(participant ?? '') ?? null };
    });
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
