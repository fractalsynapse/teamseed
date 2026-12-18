import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Pool, PoolClient } from 'pg';
import { commitIntent } from '../../../runtime/src/idempotency.ts';
import { OperationProblem, unavailableRecord } from '../../../runtime/src/problem.ts';
import { scopedCapability } from '../authority.ts';
import { participantName } from '../local-accounts.ts';
import type { Principal } from '../principal.ts';
import { lockChamberRegistry } from './chamber-registry.ts';
import { namedOrganization, requireReason } from './records.ts';

export async function recordManagedAffiliation(transaction: PoolClient, organization: string, participantId: string, evidence: string, verifier: string, at: Date) {
  // Keep one stable person-organization key for representative grants. An existing external proof keeps its own source.
  await transaction.query(`INSERT INTO verified_organization_roles (organization_id, participant_id, evidence_ref, verified_at)
    VALUES ($1,$2,$3,$4) ON CONFLICT (organization_id, participant_id) DO NOTHING`,
  [organization, participantId, 'managed-affiliation-key', at]);
  await transaction.query(`INSERT INTO managed_organization_affiliations
    (organization_id, participant_id, evidence_reference, verified_by, verified_at)
    VALUES ($1,$2,$3,$4,$5)
    ON CONFLICT (organization_id, participant_id) DO UPDATE SET evidence_reference = EXCLUDED.evidence_reference,
      verified_by = EXCLUDED.verified_by, verified_at = CASE
        WHEN managed_organization_affiliations.revoked_at IS NULL
        THEN LEAST(managed_organization_affiliations.verified_at, EXCLUDED.verified_at)
        ELSE EXCLUDED.verified_at END, revoked_at = NULL`,
  [organization, participantId, evidence, verifier, at]);
}

export function recordOrganizationAffiliation(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'readProjection'>, pool: Pool, actor: Principal, organizationId: string,
  input: { email: string; evidenceReference: string }, key: string, at = new Date()) {
  const email = input.email.trim().toLowerCase();
  const evidenceReference = requireReason(input.evidenceReference);
  return commitIntent(publishing, pool, { workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'recordOrganizationAffiliation',
    targetId: organizationId, idempotencyKey: key, normalizedInput: { email, evidenceReference } }, {
    async authorize(transaction) {
      if (actor.kind !== 'human' || !scopedCapability(actor, 'membership:admin', null)) {
        throw new OperationProblem(403, 'not_authorized', 'Membership administration requires workspace-wide authority.');
      }
      await namedOrganization(transaction, actor.workspaceId, organizationId);
    },
    async execute(transaction) {
      await lockChamberRegistry(transaction, actor.workspaceId);
      const { rows } = await transaction.query<{ participant_id: string; display_name: string | null }>(`SELECT i.participant_id, p.display_name
        FROM ${publishing.readProjection('verifiedIdentityAddress')} address JOIN ${publishing.readProjection('linkedIdentity')} i ON i.id = address.identity_id
        LEFT JOIN ${publishing.readProjection('participantDirectory')} p ON p.id = i.participant_id AND p.workspace_id = address.workspace_id
        WHERE address.workspace_id = $1 AND address.email = $2 AND address.verified_at <= $3 AND i.revoked_at IS NULL
          AND i.provider = 'teamseed' LIMIT 2`, [actor.workspaceId, email, at]);
      if (rows.length !== 1) throw unavailableRecord();
      const { participant_id: participantId, display_name } = rows[0];
      await recordManagedAffiliation(transaction, organizationId, participantId, evidenceReference, actor.id, at);
      return { organizationId, participantId, displayName: display_name ?? participantName(participantId) ?? participantId, verifiedAt: at.toISOString() };
    },
  });
}
