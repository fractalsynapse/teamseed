import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { sitePath } from '../../../ui/src/site/routes.ts';
import { commitIntent } from '../../../runtime/src/idempotency.ts';
import { OperationProblem } from '../../../runtime/src/problem.ts';
import type { AdmissionConnection } from '../../../runtime/src/admission-connections.ts';
import type { Principal } from '../principal.ts';
import { resolveAdmissionBylaw, type BylawSelection, type BylawCitation } from './admission-policy.ts';
import { chamberById, chamberRows, lockChamberRegistry, type ChamberRow } from './chamber-registry.ts';
import { hasEffectiveMembership, isFoundingChamber } from './founding-admission.ts';
import { verifyEffectiveAdmissionDecision } from './managed-admission.ts';
import { membershipById, projectMembership } from './memberships.ts';
import { outcomeLink } from './outcomes.ts';
import { invalid, requireReason, type Executor } from './records.ts';
import { requireSubject, subjectPath, type SubjectKey } from './subjects.ts';

type Authorization = { mode: 'authorized_review'; reason: string } | { mode: 'binding_decision'; decisionId: string }
  | { mode: 'founding_decision'; decisionOn: string; reference: string };
type DirectAdmission = SubjectKey & {
  chamberId: string; expectedChamberRevision: number; eligibilityEvidenceRef: string;
  memberAcceptanceRef: string; confirmedEvidence: true; authorization: Authorization;
};

type DirectAdmissionReceipt = { membership: ReturnType<typeof projectMembership>; outcomeId: string;
  authorityMode: Authorization['mode']; recordedAt: string; path: string };

const holdingPath = (membershipId: string) => sitePath('admin-member', { membershipId });

async function effectiveBylaw(publishing: Pick<PublishingDataAccess, 'versions'>, db: Executor, actor: Principal, selection: BylawSelection, at: Date) {
  try { return await resolveAdmissionBylaw(publishing, db, actor, selection, at); }
  catch (error) {
    if (error instanceof OperationProblem && (error.status === 404 || error.status === 422)) return undefined;
    throw error;
  }
}

async function reviewConflict(db: Executor, actor: Principal, key: SubjectKey, at: Date) {
  if (key.holderKind === 'individual') return key.holderId === actor.id;
  const result = await db.query(`SELECT 1 FROM membership_representations r
    JOIN memberships m ON m.id = r.membership_id
    JOIN organization_affiliation_evidence a ON a.organization_id = r.organization_id AND a.participant_id = r.participant_id
    WHERE m.workspace_id = $1 AND r.organization_id = $2 AND r.participant_id = $3
      AND m.state = 'active' AND m.effective_at <= $4 AND r.created_at <= $4 AND a.verified_at <= $4
      AND r.revoked_at IS NULL AND a.revoked_at IS NULL AND a.verified_source = m.source LIMIT 1`,
  [actor.workspaceId, key.holderId, actor.id, at]);
  return Boolean(result.rowCount);
}

export type DirectAdmissionOption = {
  chamberId: string; chamberName: string; revision: number; settingsPath: string; modes: Authorization['mode'][];
  blockedReason?: 'source_managed' | 'not_configured' | 'reviewer_required' | 'independent_reviewer_required' | 'authority_unavailable' | 'holding_exists';
  existingHoldingPath?: string; sourceLabel?: string; authorityLabel?: string; bylaw?: BylawCitation; firstAdmissionBylaw?: BylawCitation;
};

async function admissionOption(publishing: Pick<PublishingDataAccess, 'versions'>, db: Executor, actor: Principal, key: SubjectKey, row: ChamberRow, at: Date, connections: AdmissionConnection[]): Promise<DirectAdmissionOption> {
  const base = { chamberId: row.id, chamberName: row.name, revision: row.revision,
    settingsPath: sitePath('admin-chamber', { chamberId: row.id }), modes: [] as Authorization['mode'][] };
  const { rows: [existing] } = await db.query<{ id: string }>(`SELECT id FROM memberships WHERE workspace_id = $1 AND class = $2
    AND (($3 = 'individual' AND organization_id IS NULL AND participant_id = $4)
      OR ($3 = 'organization' AND organization_id = $4)) ORDER BY id LIMIT 1`, [actor.workspaceId, row.class, key.holderKind, key.holderId]);
  if (existing) return { ...base, blockedReason: 'holding_exists', existingHoldingPath: holdingPath(existing.id) };
  const admission = row.admission;
  if (row.source === 'connected_system' || row.source === 'platfolio' || row.source === 'employee_system' || admission?.state === 'connection_required') {
    const sourceLabel = admission?.state === 'connected_system'
      ? connections.find(connection => connection.id === admission.connectionId)?.label
      : admission?.state === 'connection_required' ? admission.sourceLabel : row.source === 'platfolio' ? 'Platfolio' : 'Employee system';
    return { ...base, blockedReason: 'source_managed', ...(sourceLabel && { sourceLabel }) };
  }
  if (row.state !== 'active' || row.source !== 'teamseed_invitation' || admission?.state !== 'human_review') {
    return { ...base, blockedReason: 'not_configured' };
  }
  if (!admission.reviewerIds.includes(actor.id)) return { ...base, blockedReason: 'reviewer_required' };
  const bylaw = await effectiveBylaw(publishing, db, actor, admission.bylaw, at);
  if (!bylaw) return { ...base, blockedReason: 'authority_unavailable' };
  const configured = { ...base, authorityLabel: admission.authorityLabel, bylaw };
  if (!admission.requiresDecision) {
    return await reviewConflict(db, actor, key, at) ? { ...configured, blockedReason: 'independent_reviewer_required' }
      : { ...configured, modes: ['authorized_review'] as Authorization['mode'][] };
  }
  const firstAdmissionBylaw = admission.firstAdmissionBylaw && await isFoundingChamber(db, actor.workspaceId, row.id)
    && !await hasEffectiveMembership(db, actor.workspaceId, at, row.class)
    && await effectiveBylaw(publishing, db, actor, admission.firstAdmissionBylaw, at);
  return { ...configured, modes: firstAdmissionBylaw ? ['binding_decision', 'founding_decision'] as Authorization['mode'][]
    : ['binding_decision'] as Authorization['mode'][], ...(firstAdmissionBylaw && { firstAdmissionBylaw }) };
}

export async function listDirectAdmissionOptions(publishing: Pick<PublishingDataAccess, 'versions' | 'readProjection'>, db: Executor, actor: Principal, key: SubjectKey, at: Date, connections: AdmissionConnection[]) {
  await requireSubject(publishing, db, actor, key, at);
  return { items: await Promise.all((await chamberRows(db, actor.workspaceId)).map(row => admissionOption(publishing, db, actor, key, row, at, connections))) };
}

function normalizedAuthorization(authorization: Authorization): Authorization {
  switch (authorization.mode) {
    case 'authorized_review': return { ...authorization, reason: requireReason(authorization.reason) };
    case 'founding_decision': return { ...authorization, reference: requireReason(authorization.reference) };
    case 'binding_decision': return authorization;
  }
}

export function recordDirectMembershipAdmission(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'readProjection' | 'versions'>, pool: Pool, actor: Principal, input: DirectAdmission, idempotencyKey: string,
  connections: AdmissionConnection[], referenceAt?: Date) {
  const authorization = normalizedAuthorization(input.authorization);
  const eligibilityEvidenceRef = requireReason(input.eligibilityEvidenceRef);
  const memberAcceptanceRef = requireReason(input.memberAcceptanceRef);
  const evidence = { authorization, eligibilityEvidenceRef, memberAcceptanceRef, confirmedEvidence: input.confirmedEvidence };
  const nextPath = subjectPath(input.holderKind, input.holderId) + '?' + new URLSearchParams({ view: 'admit', chamberId: input.chamberId });
  return commitIntent<DirectAdmissionReceipt>(publishing, pool, { workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'recordDirectMembershipAdmission',
    targetId: JSON.stringify([input.holderKind, input.holderId, input.chamberId]), idempotencyKey,
    normalizedInput: { ...input, ...evidence } }, {
    async authorize(transaction, replay) {
      await lockChamberRegistry(transaction, actor.workspaceId);
      await requireSubject(publishing, transaction, actor, input, referenceAt ?? new Date());
      const row = await chamberById(transaction, actor.workspaceId, input.chamberId);
      const rule = row.admission;
      if (rule?.state === 'human_review' ? !rule.reviewerIds.includes(actor.id) : Boolean(replay)) {
        throw new OperationProblem(403, 'not_authorized', 'This chamber has assigned different membership review authority.');
      }
    },
    async execute(transaction) {
      // Take the write instant after locking the registry so a queued request sees the preceding admission.
      const at = referenceAt ?? new Date();
      if (input.confirmedEvidence !== true) throw invalid('Confirm the reviewed admission evidence.');
      const row = await chamberById(transaction, actor.workspaceId, input.chamberId);
      if (row.revision !== input.expectedChamberRevision) {
        throw new OperationProblem(409, 'transition_conflict', 'The chamber changed. Review its current settings.', { nextPath });
      }
      const option = await admissionOption(publishing, transaction, actor, input, row, at, connections);
      if (option.existingHoldingPath) throw new OperationProblem(409, 'transition_conflict', 'The holder already has a recorded membership.',
        { nextPath: option.existingHoldingPath });
      if (!option.modes.includes(authorization.mode)) {
        throw new OperationProblem(409, 'transition_conflict', 'This admission authority is unavailable. Review the chamber’s current requirements.', { nextPath });
      }
      if (authorization.mode === 'binding_decision') await verifyEffectiveAdmissionDecision(publishing, transaction, actor, authorization.decisionId, at);
      if (authorization.mode === 'founding_decision' && authorization.decisionOn > at.toISOString().slice(0, 10)) {
        throw invalid('Enter a founding decision date on or before today.');
      }

      const id = `mem_${randomUUID()}`;
      const organization = input.holderKind === 'organization';
      const bylaw = authorization.mode === 'founding_decision' ? option.firstAdmissionBylaw : option.bylaw;
      await transaction.query(`INSERT INTO memberships (id, workspace_id, participant_id, class, organization_id, state,
        source, admission_mode, updated_at, effective_at, admission_bylaw)
        VALUES ($1,$2,$3,$4,$5,'active','teamseed_invitation',$6,$7,$7,$8)`,
      [id, actor.workspaceId, organization ? actor.id : input.holderId, row.class, organization ? input.holderId : null, row.admission_mode, at, bylaw]);
      const membership = projectMembership(await membershipById(transaction, actor.workspaceId, id));
      const reason = authorization.mode === 'authorized_review' ? authorization.reason : 'Recorded an authorized admission.';
      const recordedEvidence = { ...evidence, authorityLabel: option.authorityLabel };
      await transaction.query(`INSERT INTO membership_decisions (membership_id, revision, actor_id, decision, reason,
        recorded_at, chamber_name, admission_bylaw, direct_admission_evidence)
        VALUES ($1,$2,$3,'admit',$4,$5,$6,$7,$8)`, [id, membership.revision, actor.id, reason, at, row.name, bylaw, recordedEvidence]);
      return { membership, outcomeId: outcomeLink({ membership_id: id, revision: membership.revision }).outcomeId,
        authorityMode: authorization.mode, recordedAt: at.toISOString(), path: holdingPath(id) + '?view=admission-recorded' };
    },
    workEvent: receipt => ({ event: 'membership.decided', result: 'active', target: { kind: 'membership', id: receipt.membership.id },
      chamberName: receipt.membership.chamberName }),
  });
}
