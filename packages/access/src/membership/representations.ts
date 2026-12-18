import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { commitIntent } from '../../../runtime/src/idempotency.ts';
import { OperationProblem, unavailableRecord } from '../../../runtime/src/problem.ts';
import { participantName } from '../local-accounts.ts';
import { namedChoice, namedChoices, type ChoiceQuery } from '../named-choices.ts';
import type { Principal } from '../principal.ts';
import { membershipById, type MembershipRow } from './memberships.ts';
import { lockChamberRegistry } from './chamber-registry.ts';
import { checkRevision, conflict, lockHolder, membershipPage, requireReason, type Executor, type PageInput, type ReasonedRevision } from './records.ts';

type Representation = { id: string; membership_id: string; organization_id: string; participant_id: string; revision: number; revoked_at: Date | null };
export type RepresentationEvidence = Representation & { source: MembershipRow['source']; verified_at: Date; role_revoked_at: Date | null };
export const representationProjection = (row: RepresentationEvidence) => ({
  id: row.id, membershipId: row.membership_id, participantId: row.participant_id, organizationId: row.organization_id,
  revision: row.revision, state: row.revoked_at ? 'revoked' : 'active',
  ...(row.revoked_at && { revokedAt: row.revoked_at.toISOString() }),
  verifiedRole: { source: row.source, verifiedAt: row.verified_at.toISOString(), state: row.role_revoked_at ? 'revoked' : 'active' },
});

export const representationJoin = `FROM membership_representations r
  JOIN memberships m ON m.id = r.membership_id JOIN organization_affiliation_evidence v
    ON v.organization_id = r.organization_id AND v.participant_id = r.participant_id AND v.verified_source = m.source`;
const joined = `SELECT r.*, m.source, v.verified_at, v.revoked_at AS role_revoked_at ${representationJoin}`;

export async function listRepresentations(db: Executor, actor: Principal, input: PageInput & { membershipId?: string }) {
  if (input.membershipId) await membershipById(db, actor.workspaceId, input.membershipId);
  return membershipPage(db, actor, input, ['representations', input.membershipId ?? null], async (after, limit) => {
    const { rows } = await db.query<RepresentationEvidence>(`${joined} WHERE m.workspace_id = $1 AND r.id COLLATE "C" > $2
      AND ($3::text IS NULL OR r.membership_id = $3) ORDER BY r.id COLLATE "C" LIMIT $4`, [actor.workspaceId, after, input.membershipId ?? null, limit]);
    return rows.map(representationProjection);
  });
}

async function requireVerifiedSource(db: Executor, member: MembershipRow, participantId?: string) {
  if (member.source === 'teamseed_invitation' || member.source === 'connected_system') return;
  const { rowCount } = await db.query(`SELECT 1 FROM verified_organization_roles WHERE organization_id = $1
    AND ($2::text IS NULL OR participant_id = $2) AND revoked_at IS NULL AND verified_source IS NULL
    AND evidence_ref <> 'managed-affiliation-key' LIMIT 1`,
  [member.organization_id, participantId ?? null]);
  if (rowCount) throw new OperationProblem(503, 'unavailable', 'The current organization role source is unavailable.');
}

export function listRepresentativeOptions(publishing: Pick<PublishingDataAccess, 'workspaces'>, db: Executor, actor: Principal, membershipId: string,
  input: ChoiceQuery & { participantId?: string }) {
  return namedChoices(publishing.workspaces, db, actor, input, ['representatives', membershipId], input.participantId, async () => {
    const member = await membershipById(db, actor.workspaceId, membershipId);
    if (!member.organization_id || member.state !== 'active') return [];
    await requireVerifiedSource(db, member, input.participantId);
    const { rows } = await db.query<{ participant_id: string; display_name: string | null }>(`SELECT v.participant_id, person.display_name
      FROM organization_affiliation_evidence v LEFT JOIN workspace_participants person ON person.id = v.participant_id AND person.workspace_id = $4
      WHERE v.organization_id = $1 AND v.verified_source = $3 AND v.revoked_at IS NULL AND NOT EXISTS (
        SELECT 1 FROM membership_representations r WHERE r.membership_id = $2 AND r.participant_id = v.participant_id AND r.revoked_at IS NULL
      )`, [member.organization_id, membershipId, member.source, actor.workspaceId]);
    return rows.flatMap(({ participant_id: id, display_name }) => {
      const displayName = display_name ?? participantName(id);
      return displayName ? [namedChoice(id, displayName, { id, displayName })] : [];
    });
  });
}

type RepresentationInput = { membershipId: string; participantId: string; reason: string };

export async function createRepresentation(publishing: Pick<PublishingDataAccess, 'commitIntent'>, pool: Pool, actor: Principal, input: RepresentationInput, key: string) {
  const reason = requireReason(input.reason);
  return commitIntent(publishing, pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'createRepresentation', targetId: input.membershipId, idempotencyKey: key,
    normalizedInput: { ...input, reason },
  }, {
    async authorize(transaction) {
      await lockChamberRegistry(transaction, actor.workspaceId);
      const member = await membershipById(transaction, actor.workspaceId, input.membershipId, true);
      if (!participantName(input.participantId)) {
        const { rowCount } = await transaction.query('SELECT 1 FROM workspace_participants WHERE workspace_id = $1 AND id = $2',
          [actor.workspaceId, input.participantId]);
        if (!rowCount) throw unavailableRecord();
      }
      if (!member.organization_id || member.state !== 'active') throw conflict('Only active organization memberships can have a representative.');
      await requireVerifiedSource(transaction, member, input.participantId);
      const managed = member.source === 'teamseed_invitation' || member.source === 'connected_system';
      const { rowCount } = await transaction.query(managed
        ? `SELECT 1 FROM managed_organization_affiliations WHERE organization_id = $1 AND participant_id = $2 AND revoked_at IS NULL FOR SHARE`
        : `SELECT 1 FROM verified_organization_roles WHERE organization_id = $1 AND participant_id = $2 AND verified_source = $3 AND revoked_at IS NULL FOR SHARE`,
      [member.organization_id, input.participantId, ...(managed ? [] : [member.source])]);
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
      return representationProjection(await representationById(transaction, actor.workspaceId, row.id));
    },
  });
}

async function representationById(db: Executor, workspace: string, id: string) {
  const { rows: [row] } = await db.query<RepresentationEvidence>(`${joined} WHERE m.workspace_id = $1 AND r.id = $2 FOR UPDATE OF r`, [workspace, id]);
  if (!row) throw unavailableRecord();
  return row;
}

export async function revokeRepresentation(publishing: Pick<PublishingDataAccess, 'commitIntent'>, pool: Pool, actor: Principal, id: string, input: ReasonedRevision, key: string) {
  const reason = requireReason(input.reason);
  return commitIntent(publishing, pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'revokeRepresentation', targetId: id,
    idempotencyKey: key, normalizedInput: { ...input, reason },
  }, {
    async authorize(transaction) {
      await lockChamberRegistry(transaction, actor.workspaceId);
      const grant = await representationById(transaction, actor.workspaceId, id);
      await membershipById(transaction, actor.workspaceId, grant.membership_id, true);
    },
    async execute(transaction) {
      const current = await representationById(transaction, actor.workspaceId, id);
      checkRevision(current.revision, input.expectedRevision);
      if (current.revoked_at) throw conflict('This representation was already revoked.');
      await transaction.query(`UPDATE membership_representations SET revoked_at = now(),
        revision = revision + 1, revoked_by = $2, revoke_reason = $3 WHERE id = $1`, [id, actor.id, reason]);
      return representationProjection(await representationById(transaction, actor.workspaceId, id));
    },
  });
}
