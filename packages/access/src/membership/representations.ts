import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { commitIntent } from '../../../runtime/src/idempotency.ts';
import { unavailableRecord } from '../../../runtime/src/problem.ts';
import type { Principal } from '../principal.ts';
import { membershipById, type MembershipRow } from './memberships.ts';
import { checkRevision, conflict, lockHolder, membershipPage, requireReason, type Executor, type PageInput, type ReasonedRevision } from './records.ts';

type Representation = { id: string; membership_id: string; organization_id: string; participant_id: string; revision: number; revoked_at: Date | null };
type RepresentationEvidence = Representation & { source: MembershipRow['source']; verified_at: Date; role_revoked_at: Date | null };
const projection = (row: RepresentationEvidence) => ({
  id: row.id, membershipId: row.membership_id, participantId: row.participant_id, organizationId: row.organization_id,
  revision: row.revision, state: row.revoked_at ? 'revoked' : 'active',
  verifiedRole: { source: row.source, verifiedAt: row.verified_at.toISOString(), state: row.role_revoked_at ? 'revoked' : 'active' },
});

const joined = `SELECT r.*, m.source, v.verified_at, v.revoked_at AS role_revoked_at FROM membership_representations r
  JOIN memberships m ON m.id = r.membership_id JOIN verified_organization_roles v
    ON v.organization_id = r.organization_id AND v.participant_id = r.participant_id`;

export async function listRepresentations(db: Executor, actor: Principal, input: PageInput & { membershipId?: string }) {
  if (input.membershipId) await membershipById(db, actor.workspaceId, input.membershipId);
  return membershipPage(db, actor, input, ['representations', input.membershipId ?? null], async (after, limit) => {
    const { rows } = await db.query<RepresentationEvidence>(`${joined} WHERE m.workspace_id = $1 AND r.id COLLATE "C" > $2
      AND ($3::text IS NULL OR r.membership_id = $3) ORDER BY r.id COLLATE "C" LIMIT $4`, [actor.workspaceId, after, input.membershipId ?? null, limit]);
    return rows.map(projection);
  });
}

type RepresentationInput = { membershipId: string; participantId: string; reason: string };

export async function createRepresentation(pool: Pool, actor: Principal, input: RepresentationInput, key: string) {
  const reason = requireReason(input.reason);
  return commitIntent(pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'createRepresentation', targetId: input.membershipId, idempotencyKey: key,
    normalizedInput: { ...input, reason },
  }, {
    async authorize(transaction) {
      const member = await membershipById(transaction, actor.workspaceId, input.membershipId, true);
      if (!member.organization_id || member.state !== 'active') throw conflict('Only active organization memberships can have a representative.');
      const { rowCount } = await transaction.query(`SELECT 1 FROM verified_organization_roles WHERE organization_id = $1
        AND participant_id = $2 AND revoked_at IS NULL FOR SHARE`, [member.organization_id, input.participantId]);
      if (!rowCount) throw conflict('The person’s role in this organization must be verified first.');
    },
    async execute(transaction) {
      await lockHolder(transaction, actor.workspaceId, 'representation', input.membershipId, input.participantId);
      const member = await membershipById(transaction, actor.workspaceId, input.membershipId, true);
      const { rows: [row] } = await transaction.query<{ id: string }>(`INSERT INTO membership_representations
        (id, membership_id, organization_id, participant_id, created_by, reason) VALUES ($1,$2,$3,$4,$5,$6)
        ON CONFLICT (membership_id, participant_id) WHERE revoked_at IS NULL DO NOTHING RETURNING id`,
      [`repr_${randomUUID()}`, member.id, member.organization_id, input.participantId, actor.id, reason]);
      if (!row) throw conflict('This person already represents the membership.');
      return projection(await representationById(transaction, actor.workspaceId, row.id));
    },
  });
}

async function representationById(db: Executor, workspace: string, id: string) {
  const { rows: [row] } = await db.query<RepresentationEvidence>(`${joined} WHERE m.workspace_id = $1 AND r.id = $2 FOR UPDATE OF r`, [workspace, id]);
  if (!row) throw unavailableRecord();
  return row;
}

export async function revokeRepresentation(pool: Pool, actor: Principal, id: string, input: ReasonedRevision, key: string) {
  const reason = requireReason(input.reason);
  return commitIntent(pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'revokeRepresentation', targetId: id,
    idempotencyKey: key, normalizedInput: { ...input, reason },
  }, {
    async authorize(transaction) { await representationById(transaction, actor.workspaceId, id); },
    async execute(transaction) {
      const current = await representationById(transaction, actor.workspaceId, id);
      checkRevision(current.revision, input.expectedRevision);
      if (current.revoked_at) throw conflict('This representation was already revoked.');
      await transaction.query(`UPDATE membership_representations SET revoked_at = now(),
        revision = revision + 1, revoked_by = $2, revoke_reason = $3 WHERE id = $1`, [id, actor.id, reason]);
      return projection(await representationById(transaction, actor.workspaceId, id));
    },
  });
}
