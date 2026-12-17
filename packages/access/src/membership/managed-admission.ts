import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { readAuthorizedDecision } from '../../../governance/src/decision-records.ts';
import { commitIntent } from '../../../runtime/src/idempotency.ts';
import { normalizeOrganizationName } from '../../../runtime/src/installation.ts';
import { OperationProblem } from '../../../runtime/src/problem.ts';
import { scopedCapability } from '../authority.ts';
import type { Principal } from '../principal.ts';
import { membershipById, projectMembership } from './memberships.ts';
import { checkRevision, conflict, invalid, requireReason, type Executor, type Revision } from './records.ts';
import { requireAssignedReviewer } from './admission-policy.ts';
import { lockChamberRegistry } from './chamber-registry.ts';

type AdmissionOutcome = 'admit' | 'decline';
type AdmissionEvidence = {
  decision_id: string; membership_revision: number; authorized_outcome: AdmissionOutcome; verified_at: Date;
};
type EvidenceInput = Revision & { decisionId: string; authorizedOutcome: AdmissionOutcome; verificationStatement: string };

function requireAdmissionAuthority(actor: Principal) {
  if (actor.kind !== 'human' || !scopedCapability(actor, 'membership:admin', null)) {
    throw new OperationProblem(403, 'not_authorized', 'Membership administration requires workspace-wide authority.');
  }
}

export function createMembershipOrganization(publishing: Pick<PublishingDataAccess, 'commitIntent'>, pool: Pool, actor: Principal, input: { name: string }, key: string) {
  const name = normalizeOrganizationName(input.name);
  return commitIntent(publishing, pool, { workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'createMembershipOrganization',
    targetId: actor.workspaceId, idempotencyKey: key, normalizedInput: { name } }, {
    async authorize() { requireAdmissionAuthority(actor); },
    async execute(transaction) {
      if (!name) throw invalid('Enter an organization name on one line.');
      const { rows: [organization] } = await transaction.query<{ id: string; name: string }>(`INSERT INTO membership_organizations
        (id, workspace_id, name) VALUES ($1,$2,$3) RETURNING id, name`, [`org_${randomUUID()}`, actor.workspaceId, name]);
      return organization;
    },
  });
}

export async function currentAdmissionEvidence(db: Executor, membershipId: string, at: Date) {
  const { rows: [evidence] } = await db.query<AdmissionEvidence>(`SELECT decision_id, membership_revision, authorized_outcome, verified_at
    FROM managed_admission_evidence WHERE membership_id = $1 AND verified_at <= $2 ORDER BY membership_revision DESC LIMIT 1`, [membershipId, at]);
  return evidence;
}

export async function verifyEffectiveAdmissionDecision(publishing: Pick<PublishingDataAccess, 'readProjection' | 'versions'>, db: Executor, actor: Principal, decisionId: string, at: Date) {
  const { row, candidate } = await readAuthorizedDecision(publishing, db, actor, decisionId, at);
  if (row.mode !== 'binding' || row.outcome !== 'adopted' || row.adopted_version_id !== candidate.id ||
    !row.effective_at || row.effective_at > at || candidate.decisionId !== row.id || !candidate.effectiveAt || candidate.effectiveAt > at) {
    throw conflict('Choose a binding adopted decision that is already in effect.');
  }
  return row;
}

export function recordMembershipAdmissionEvidence(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'readProjection' | 'versions'>, pool: Pool, actor: Principal, id: string, input: EvidenceInput, key: string, at = new Date()) {
  const verificationStatement = requireReason(input.verificationStatement);
  return commitIntent(publishing, pool, { workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'recordMembershipAdmissionEvidence',
    targetId: id, idempotencyKey: key, normalizedInput: { ...input, verificationStatement } }, {
    async authorize(transaction) {
      requireAdmissionAuthority(actor);
      await lockChamberRegistry(transaction, actor.workspaceId);
      const holding = await membershipById(transaction, actor.workspaceId, id);
      await requireAssignedReviewer(transaction, actor, holding.class);
      await verifyEffectiveAdmissionDecision(publishing, transaction, actor, input.decisionId, at);
    },
    async execute(transaction) {
      await lockChamberRegistry(transaction, actor.workspaceId);
      const holding = await membershipById(transaction, actor.workspaceId, id, true);
      checkRevision(holding.revision, input.expectedRevision);
      if (holding.state !== 'pending' || holding.source !== 'teamseed_invitation' || holding.admission_mode !== 'recorded_governance_decision') {
        throw conflict('This holding is not awaiting a governing admission decision.');
      }
      const revision = holding.revision + 1;
      await transaction.query('UPDATE memberships SET revision = $2, updated_at = $3 WHERE id = $1', [id, revision, at]);
      await transaction.query(`INSERT INTO managed_admission_evidence
        (membership_id, membership_revision, decision_id, authorized_outcome, verification_statement, verified_by, verified_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7)`, [id, revision, input.decisionId, input.authorizedOutcome, verificationStatement, actor.id, at]);
      return projectMembership({ ...holding, revision, updated_at: at });
    },
    workEvent: () => ({ event: 'membership.admission_evidence_recorded', result: input.authorizedOutcome,
      target: { kind: 'membership', id } }),
  });
}
