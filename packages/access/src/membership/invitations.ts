import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { sitePath } from '../../../contracts/src/site.ts';
import { localAccounts } from '../local-accounts.ts';
import type { Principal } from '../principal.ts';
import { namedChoice, namedChoices, type ChoiceQuery } from '../named-choices.ts';
import { commitIntent } from '../../../runtime/src/idempotency.ts';
import { OperationProblem, unavailableRecord } from '../../../runtime/src/problem.ts';
import { pendingInvestor } from './memberships.ts';
import { checkRevision, conflict, lockHolder, membershipPage, namedOrganization, type ChamberClass, type Executor,
  type PageInput, type Revision } from './records.ts';

type InvitationState = 'pending' | 'accepted' | 'expired' | 'revoked';
type InvitationRow = {
  id: string; email: string; class: 'investor'; organization_id: string | null; organization_name: string | null;
  state: InvitationState; revision: number; expires_at: Date; recipient_display_name: string | null;
};

const joined = `SELECT i.*, o.name AS organization_name FROM membership_invitations i LEFT JOIN membership_organizations o ON o.id = i.organization_id`;

const stateAt = (row: InvitationRow, now: Date) => row.state === 'pending' && row.expires_at <= now ? 'expired' : row.state;
function projectInvitation(row: InvitationRow, now: Date, managed = false) {
  return { id: row.id, class: row.class, organizationName: row.organization_name, state: stateAt(row, now),
    expiresAt: row.expires_at.toISOString(), revision: row.revision, path: sitePath('invitation', { invitationId: row.id }),
    ...(managed && row.recipient_display_name && { recipientDisplayName: row.recipient_display_name }) };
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
    return rows.map((row) => projectInvitation(row, now, managed));
  });
}

async function invitationOrganizations(db: Executor, actor: Principal, at: Date, organizationId?: string) {
  const { rows } = await db.query<{ id: string; name: string }>(`
    SELECT o.id, o.name FROM membership_organizations o
    WHERE o.workspace_id = $1 AND ($2::text IS NULL OR o.id = $2)
      AND EXISTS (SELECT 1 FROM verified_organization_roles proof WHERE proof.organization_id = o.id
        AND proof.verified_source IS NOT NULL AND proof.verified_at <= $3 AND proof.revoked_at IS NULL)`,
  [actor.workspaceId, organizationId ?? null, at]);
  return rows;
}

export function listInvitationOrganizationOptions(db: Executor, actor: Principal, input: ChoiceQuery & { organizationId?: string }, at: Date) {
  return namedChoices(db, actor, input, ['invitation-organizations'], input.organizationId, async () =>
    (await invitationOrganizations(db, actor, at, input.organizationId)).map((organization) => namedChoice(organization.id, organization.name, organization)),
  { emptyExact: true });
}

type InvitationInput = { class: ChamberClass; organizationId?: string; email: string; recipientDisplayName?: string };

export async function createInvitation(pool: Pool, actor: Principal, input: InvitationInput, key: string, now: Date) {
  if (input.class !== 'investor') throw new OperationProblem(403, 'not_authorized', 'Investor invitations are issued here. Other memberships use their designated source.');
  const email = input.email.trim().toLowerCase();
  const organization = input.organizationId ?? null;
  const recipientDisplayName = input.recipientDisplayName?.trim() || undefined;
  return commitIntent(pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'createInvitation', targetId: organization ?? actor.workspaceId,
    idempotencyKey: key, normalizedInput: { class: input.class, email, organization, ...(recipientDisplayName && { recipientDisplayName }) },
  }, {
    async authorize(transaction) {
      if (organization && !(await invitationOrganizations(transaction, actor, now, organization)).length) throw unavailableRecord();
    },
    async execute(transaction) {
      await lockHolder(transaction, actor.workspaceId, 'investor-invitation', email, organization);
      const scope = [actor.workspaceId, email, organization];
      await transaction.query(`UPDATE membership_invitations SET state = 'expired', revision = revision + 1
        WHERE workspace_id = $1 AND email = $2 AND organization_id IS NOT DISTINCT FROM $3 AND state = 'pending' AND expires_at <= $4`, [...scope, now]);
      const { rows: [existing] } = await transaction.query<InvitationRow>(`${joined} WHERE i.workspace_id = $1 AND i.email = $2
        AND i.organization_id IS NOT DISTINCT FROM $3 AND i.state = 'pending'`, scope);
      if (existing) return projectInvitation(existing, now, true);
      const expires = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
      const { rows: [row] } = await transaction.query<InvitationRow>(`INSERT INTO membership_invitations
        (id, workspace_id, email, class, organization_id, issued_by, expires_at, state, recipient_display_name)
        VALUES ($1,$2,$3,'investor',$4,$5,$6,'pending',$7) RETURNING *`,
      [`inv_${randomUUID()}`, actor.workspaceId, email, organization, actor.id, expires, recipientDisplayName ?? null]);
      return projectInvitation({ ...row, organization_name: await namedOrganization(transaction, actor.workspaceId, organization) }, now, true);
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

export async function revokeInvitation(pool: Pool, actor: Principal, id: string, input: Revision, key: string, now: Date) {
  return commitIntent(pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'revokeInvitation', targetId: id, idempotencyKey: key, normalizedInput: input,
  }, {
    async authorize(transaction) { await invitationById(transaction, actor.workspaceId, id, undefined, true); },
    async execute(transaction) {
      const row = await invitationById(transaction, actor.workspaceId, id, undefined, true);
      checkRevision(row.revision, input.expectedRevision);
      if (stateAt(row, now) !== 'pending') throw conflict('Only a pending invitation can be revoked.');
      await transaction.query(`UPDATE membership_invitations SET state = 'revoked', revision = revision + 1 WHERE id = $1`, [id]);
      return projectInvitation({ ...row, state: 'revoked', revision: row.revision + 1 }, now, true);
    },
  });
}
