import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { sitePath } from '../../../contracts/src/site.ts';
import type { Principal } from '../principal.ts';
import { OperationProblem, unavailableRecord } from '../../../runtime/src/problem.ts';
import { commitIntent } from '../../../runtime/src/idempotency.ts';
import { participantName } from '../local-accounts.ts';
import { projectActivity, type ActivityRow } from './activity.ts';
import { checkRevision, conflict, lockHolder, membershipPage, namedOrganization, requireReason, scopedPageCursor, type ChamberClass, type Executor,
  type MembershipState, type PageInput, type ReasonedRevision } from './records.ts';

export type MembershipRow = {
  id: string; participant_id: string; class: ChamberClass; state: MembershipState; source: 'platfolio' | 'employee_system' | 'investor_admission';
  organization_id: string | null; organization_name: string | null; revision: number; updated_at: Date;
  effective_at: Date | null; pending_since: Date | null;
} & ActivityRow;

export function projectMembership(row: MembershipRow) {
  return { id: row.id, participantId: row.participant_id, class: row.class, state: row.state,
    organizationId: row.organization_id, organizationName: row.organization_name, revision: row.revision,
    updatedAt: row.updated_at.toISOString(), nextPath: sitePath('membership-request'), source: row.source,
    effectiveAt: row.effective_at?.toISOString() ?? null, pendingSince: row.state === 'pending' ? row.pending_since?.toISOString() ?? null : null,
    ...(row.source === 'platfolio' ? { activity: projectActivity(row) } : {}) };
}

const columns = 'm.*, o.name AS organization_name, a.sync_state, a.checked_at, a.as_of, a.snapshot';
const membershipFrom = `FROM memberships m
  LEFT JOIN membership_organizations o ON o.id = m.organization_id
  LEFT JOIN platfolio_membership_activity a ON a.membership_id = m.id`;
const joined = `SELECT ${columns} ${membershipFrom}`;

export async function membershipById(db: Executor, workspace: string, id: string, forUpdate = false) {
  const { rows: [row] } = await db.query<MembershipRow>(`${joined} WHERE m.workspace_id = $1 AND m.id = $2 ${forUpdate ? 'FOR UPDATE OF m' : ''}`, [workspace, id]);
  if (!row) throw unavailableRecord();
  return row;
}

export async function accountMemberships(db: Executor, actor: Principal) {
  const { rows } = await db.query<MembershipRow>(`${joined} WHERE m.workspace_id = $1 AND (
    (m.participant_id = $2 AND (m.organization_id IS NULL OR m.source = 'investor_admission')) OR EXISTS (
      SELECT 1 FROM membership_representations r JOIN verified_organization_roles v USING (organization_id, participant_id)
      WHERE r.membership_id = m.id AND r.participant_id = $2 AND r.revoked_at IS NULL AND v.revoked_at IS NULL
    )) ORDER BY m.class, m.id`, [actor.workspaceId, actor.id]);
  return rows.map(projectMembership);
}

function projectListedMembership(row: MembershipRow) {
  const holderDisplayName = row.organization_id
    ? row.organization_name || row.organization_id
    : participantName(row.participant_id) || row.participant_id;
  return { ...projectMembership(row), holderDisplayName };
}

async function listPendingInvestors(db: Executor, actor: Principal, input: PageInput) {
  const { limit, cursor } = await scopedPageCursor<{ id: string; pendingSince: string | null }>(db, actor, input,
    ['admin-memberships', 'pending', 'investor', 'oldest_pending']);
  const after = input.cursor ? cursor.decode(input.cursor) : null;
  // Retain the database timestamp's full precision in the cursor. JavaScript dates round to milliseconds.
  const { rows } = await db.query<MembershipRow & { cursor_time: string | null }>(`
    SELECT ${columns}, m.pending_since::text AS cursor_time ${membershipFrom}
    WHERE m.workspace_id = $1 AND m.class = 'investor' AND m.state = 'pending' AND m.source = 'investor_admission'
      AND ($2::text IS NULL OR
        (m.pending_since IS NULL, COALESCE(m.pending_since, '-infinity'), m.id COLLATE "C") >
        ($3::timestamptz IS NULL, COALESCE($3::timestamptz, '-infinity'), $2 COLLATE "C"))
    ORDER BY m.pending_since ASC NULLS LAST, m.id COLLATE "C" LIMIT $4`,
  [actor.workspaceId, after?.id ?? null, after?.pendingSince ?? null, limit + 1]);
  const last = rows[limit - 1];
  return { items: rows.slice(0, limit).map(projectListedMembership),
    nextCursor: rows.length > limit ? cursor.encode({ id: last.id, pendingSince: last.cursor_time }) : null };
}

export async function listMemberships(db: Executor, actor: Principal,
  input: PageInput & { state?: MembershipState; class?: ChamberClass; order?: 'oldest_pending' }) {
  if (input.order === 'oldest_pending') {
    if (input.class !== 'investor' || input.state !== 'pending') {
      throw new OperationProblem(400, 'invalid_request', 'Oldest pending order requires the pending investor admission filters.');
    }
    return listPendingInvestors(db, actor, input);
  }
  return membershipPage(db, actor, input, ['admin-memberships', input.state ?? null, input.class ?? null], async (after, limit) => {
    const { rows } = await db.query<MembershipRow>(`${joined} WHERE m.workspace_id = $1 AND m.id COLLATE "C" > $2
      AND ($3::text IS NULL OR m.state = $3) AND ($4::text IS NULL OR m.class = $4) ORDER BY m.id COLLATE "C" LIMIT $5`,
    [actor.workspaceId, after, input.state ?? null, input.class ?? null, limit]);
    return rows.map(projectListedMembership);
  });
}

export async function pendingInvestor(transaction: PoolClient, workspace: string, participant: string, organization: string | null) {
  const holder = organization ?? participant;
  await lockHolder(transaction, workspace, 'investor-holder', holder);
  const { rows: [existing] } = await transaction.query<MembershipRow>(`${joined} WHERE m.workspace_id = $1 AND m.class = 'investor'
    AND (($3::text IS NULL AND m.organization_id IS NULL AND m.participant_id = $2) OR m.organization_id = $3) FOR UPDATE OF m`, [workspace, participant, organization]);
  if (existing) {
    if (existing.participant_id !== participant) throw conflict('This organization has a recorded investor membership.');
    if (existing.state !== 'pending') throw conflict('The holder already has a recorded membership outcome.');
    return projectMembership(existing);
  }
  const name = await namedOrganization(transaction, workspace, organization);
  const { rows: [row] } = await transaction.query<MembershipRow>(`INSERT INTO memberships (id, workspace_id, participant_id, class, organization_id, state, source, pending_since)
    VALUES ($1,$2,$3,'investor',$4,'pending','investor_admission',now()) RETURNING *`, [`mem_${randomUUID()}`, workspace, participant, organization]);
  return projectMembership({ ...row, organization_name: name });
}

type DecisionInput = ReasonedRevision & { decision: 'admit' | 'decline' | 'revoke'; memberSummary?: string };

export async function decideMembership(pool: Pool, actor: Principal, id: string, input: DecisionInput, key: string, at?: Date) {
  const reason = requireReason(input.reason);
  const memberSummary = input.memberSummary?.trim() || null;
  return commitIntent(pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'decideMembership', targetId: id, idempotencyKey: key,
    normalizedInput: { decision: input.decision, expectedRevision: input.expectedRevision, reason, ...(memberSummary ? { memberSummary } : {}) },
  }, {
    async authorize(transaction) {
      const row = await membershipById(transaction, actor.workspaceId, id, true);
      if (row.source !== 'investor_admission') throw new OperationProblem(403, 'not_authorized', 'Manage this membership at its source.');
    },
    async execute(transaction) {
      const row = await membershipById(transaction, actor.workspaceId, id, true);
      checkRevision(row.revision, input.expectedRevision);
      const required = input.decision === 'revoke' ? 'active' : 'pending';
      if (row.state !== required) throw conflict('This decision is unavailable in the current membership state.');
      if (input.decision === 'admit' && row.organization_id) {
        const { rowCount } = await transaction.query(`SELECT 1 FROM verified_organization_roles WHERE organization_id = $1
          AND participant_id = $2 AND revoked_at IS NULL FOR SHARE`, [row.organization_id, row.participant_id]);
        if (!rowCount) throw conflict('Verify the recipient’s organization role before admitting this holder.');
      }
      const state = { admit: 'active', decline: 'declined', revoke: 'revoked' }[input.decision];
      const { rows: [result] } = await transaction.query<MembershipRow>(`UPDATE memberships SET state = $2, revision = revision + 1,
        updated_at = COALESCE($3, now()), effective_at = CASE WHEN $2 = 'active' THEN COALESCE(effective_at, $3, now()) ELSE effective_at END
        WHERE id = $1 RETURNING *`, [id, state, at ?? null]);
      await transaction.query(`INSERT INTO membership_decisions (membership_id, revision, actor_id, decision, reason, recorded_at, member_summary)
        VALUES ($1,$2,$3,$4,$5,$6,$7)`, [id, result.revision, actor.id, input.decision, reason, result.updated_at, memberSummary]);
      return projectMembership({ ...result, organization_name: row.organization_name });
    },
    workEvent: (membership) => ({ event: 'membership.decided', result: membership.state,
      target: { kind: 'membership', id: membership.id },
      notice: { topic: 'membership', title: 'Your investor membership was updated', path: membership.nextPath } }),
  });
}
