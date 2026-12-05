import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { sitePath } from '../../../contracts/src/site.ts';
import { localAccounts } from '../local-accounts.ts';
import type { Principal } from '../principal.ts';
import { commitIntent } from '../../../runtime/src/idempotency.ts';
import { OperationProblem, unavailableRecord } from '../../../runtime/src/problem.ts';
import { pendingInvestor } from './memberships.ts';
import { checkRevision, conflict, lockHolder, membershipPage, namedOrganization, requireReason, type ChamberClass, type Executor,
  type PageInput, type ReasonedRevision, type Revision } from './records.ts';

type InvitationState = 'pending' | 'accepted' | 'expired' | 'revoked';
type InvitationRow = {
  id: string; email: string; class: 'investor'; organization_id: string | null; organization_name: string | null;
  state: InvitationState; revision: number; expires_at: Date;
};

const joined = `SELECT i.*, o.name AS organization_name FROM membership_invitations i LEFT JOIN membership_organizations o ON o.id = i.organization_id`;

const stateAt = (row: InvitationRow, now: Date) => row.state === 'pending' && row.expires_at <= now ? 'expired' : row.state;
function projectInvitation(row: InvitationRow, now: Date) {
  return { id: row.id, class: row.class, organizationName: row.organization_name, state: stateAt(row, now),
    expiresAt: row.expires_at.toISOString(), revision: row.revision, path: sitePath('invitation', { invitationId: row.id }) };
}

function addressOf(actor: Principal) {
  const email = Object.hasOwn(localAccounts, actor.id) ? localAccounts[actor.id].email : undefined;
  if (!email) throw unavailableRecord();
  return email.toLowerCase();
}

async function invitationById(db: Executor, workspace: string, id: string, email?: string, forUpdate = false) {
  const { rows: [row] } = await db.query<InvitationRow>(`${joined} WHERE i.workspace_id = $1 AND i.id = $2
    AND ($3::text IS NULL OR i.email = $3) ${forUpdate ? 'FOR UPDATE OF i' : ''}`, [workspace, id, email ?? null]);
  if (!row) throw unavailableRecord();
  return row;
}

export async function getInvitation(db: Executor, actor: Principal, id: string, now: Date) {
  return projectInvitation(await invitationById(db, actor.workspaceId, id, addressOf(actor)), now);
}

export async function listInvitations(db: Executor, actor: Principal, input: PageInput & { state?: InvitationState }, now: Date, managed: boolean) {
  const email = managed ? null : addressOf(actor);
  return membershipPage(db, actor, input, [managed ? 'managed-invitations' : 'received-invitations', input.state ?? null], async (after, limit) => {
    const { rows } = await db.query<InvitationRow>(`${joined} WHERE i.workspace_id = $1 AND i.id COLLATE "C" > $2
      AND ($3::text IS NULL OR i.email = $3)
      AND ($4::text IS NULL OR (CASE WHEN i.state = 'pending' AND i.expires_at <= $5 THEN 'expired' ELSE i.state END) = $4)
      ORDER BY i.id COLLATE "C" LIMIT $6`, [actor.workspaceId, after, email, input.state ?? null, now, limit]);
    return rows.map((row) => projectInvitation(row, now));
  });
}

type InvitationInput = { class: ChamberClass; organizationId?: string; email: string };

export async function createInvitation(pool: Pool, actor: Principal, input: InvitationInput, key: string, now: Date) {
  if (input.class !== 'investor') throw new OperationProblem(403, 'not_authorized', 'Investor invitations are issued here. Other memberships use their designated source.');
  const email = input.email.trim().toLowerCase();
  const organization = input.organizationId ?? null;
  return commitIntent(pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'createInvitation', targetId: organization ?? actor.workspaceId,
    idempotencyKey: key, normalizedInput: { class: input.class, email, organization },
  }, {
    async authorize(transaction) { await namedOrganization(transaction, actor.workspaceId, organization); },
    async execute(transaction) {
      await lockHolder(transaction, actor.workspaceId, 'investor-invitation', email, organization);
      const scope = [actor.workspaceId, email, organization];
      await transaction.query(`UPDATE membership_invitations SET state = 'expired', revision = revision + 1
        WHERE workspace_id = $1 AND email = $2 AND organization_id IS NOT DISTINCT FROM $3 AND state = 'pending' AND expires_at <= $4`, [...scope, now]);
      const { rows: [existing] } = await transaction.query<InvitationRow>(`${joined} WHERE i.workspace_id = $1 AND i.email = $2
        AND i.organization_id IS NOT DISTINCT FROM $3 AND i.state = 'pending'`, scope);
      if (existing) return projectInvitation(existing, now);
      const expires = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
      const { rows: [row] } = await transaction.query<InvitationRow>(`INSERT INTO membership_invitations
        (id, workspace_id, email, class, organization_id, issued_by, expires_at, state) VALUES ($1,$2,$3,'investor',$4,$5,$6,'pending') RETURNING *`,
      [`inv_${randomUUID()}`, actor.workspaceId, email, organization, actor.id, expires]);
      return projectInvitation({ ...row, organization_name: await namedOrganization(transaction, actor.workspaceId, organization) }, now);
    },
  });
}

export async function acceptInvitation(pool: Pool, actor: Principal, id: string, input: Revision, key: string, now: Date) {
  const email = addressOf(actor);
  return commitIntent(pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'acceptInvitation', targetId: id, idempotencyKey: key, normalizedInput: input,
  }, {
    async authorize(transaction) { await invitationById(transaction, actor.workspaceId, id, email, true); },
    async execute(transaction) {
      const row = await invitationById(transaction, actor.workspaceId, id, email, true);
      checkRevision(row.revision, input.expectedRevision);
      if (stateAt(row, now) !== 'pending') throw conflict('This invitation is no longer available. Contact the inviter for a new link.');
      if (row.organization_id) {
        const { rowCount } = await transaction.query(`SELECT 1 FROM verified_organization_roles WHERE organization_id = $1
          AND participant_id = $2 AND revoked_at IS NULL FOR SHARE`, [row.organization_id, actor.id]);
        if (!rowCount) throw conflict('Verify your organization role before accepting this invitation.');
      }
      const member = await pendingInvestor(transaction, actor.workspaceId, actor.id, row.organization_id);
      await transaction.query(`UPDATE membership_invitations SET state = 'accepted', revision = revision + 1, accepted_membership_id = $2 WHERE id = $1`, [id, member.id]);
      return member;
    },
  });
}

export async function revokeInvitation(pool: Pool, actor: Principal, id: string, input: ReasonedRevision, key: string, now: Date) {
  const reason = requireReason(input.reason);
  return commitIntent(pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'revokeInvitation', targetId: id, idempotencyKey: key, normalizedInput: { ...input, reason },
  }, {
    async authorize(transaction) { await invitationById(transaction, actor.workspaceId, id, undefined, true); },
    async execute(transaction) {
      const row = await invitationById(transaction, actor.workspaceId, id, undefined, true);
      checkRevision(row.revision, input.expectedRevision);
      if (stateAt(row, now) !== 'pending') throw conflict('Only a pending invitation can be revoked.');
      await transaction.query(`UPDATE membership_invitations SET state = 'revoked', revision = revision + 1, reason = $2 WHERE id = $1`, [id, reason]);
      return projectInvitation({ ...row, state: 'revoked', revision: row.revision + 1 }, now);
    },
  });
}
