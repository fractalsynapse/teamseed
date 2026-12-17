import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import { sitePath } from '../../ui/src/site/routes.ts';
import { ballotParticipationPresent } from '../../governance/src/ballot-records.ts';
import { commitIntent } from '../../runtime/src/idempotency.ts';
import { inTransaction } from '@fractalsynapse/treeseed/postgres';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { participantName, verifiedSubject, type IdentityProof, type IdentityProvider } from './local-accounts.ts';
import { checkRevision, conflict, invalid, lockHolder, membershipPage, requireReason, type Executor, type PageInput } from './membership/records.ts';
import type { Principal } from './principal.ts';
import { scopedCapability } from './authority.ts';
import { accountMemberships } from './membership/memberships.ts';
import { accountMembershipParticipation } from './membership/participation.ts';

type Subject = { id: string; participantId: string };
type Choice = 'keep_separate' | 'refer_to_source';
type Disposition = { decision: Choice; actorId: string; recordedAt: string; reason: string; reviewedCategories: Kind[]; impacts: Impact[] };
type CaseRow = { id: string; revision: number; participant_a: string; participant_b: string; disposition: Disposition | null };
type ProofRow = { participant_id: string; provider: IdentityProvider; verified_at: Date | null; expires_at: Date | null; revoked_at: Date | null };
export const recoveryKinds = ['membership_and_representation', 'ballot_eligibility_and_receipts', 'authority_and_agent_grants', 'document_ownership'] as const;
type Kind = typeof recoveryKinds[number];
type Impact = { kind: Kind; state: 'present' | 'none' | 'unavailable' };
type State = 'proof_required' | 'review_ready' | 'resolved';
const proofLifetime = 15 * 60_000;
const recoveryTime = () => visualReferenceTime() ?? new Date();

function isFresh(proof: ProofRow, now: Date) {
  return !proof.revoked_at && proof.verified_at !== null && proof.verified_at <= now && proof.expires_at !== null && proof.expires_at > now;
}

export function freshAuthentication(authTime: unknown, issuedAt: Date, now: Date) {
  return typeof authTime === 'number' && Number.isSafeInteger(authTime) && authTime >= Math.floor(issuedAt.getTime() / 1000)
    && authTime <= Math.floor(now.getTime() / 1000) && now.getTime() - issuedAt.getTime() <= 10 * 60_000;
}

export async function openIdentityRecovery(pool: Pool, workspaceId: string, first: Subject, second: Subject) {
  if (first.participantId === second.participantId) throw conflict('Recovery requires two separate participant records.');
  const pair = [first.participantId, second.participantId].sort();
  return inTransaction(pool, async (transaction) => {
    await lockHolder(transaction, workspaceId, 'identity-recovery', ...pair);
    const { rowCount } = await transaction.query(`SELECT 1 FROM participant_identities
      WHERE ((id = $1 AND participant_id = $2) OR (id = $3 AND participant_id = $4)) AND revoked_at IS NULL AND NOT restore_detached ORDER BY id FOR SHARE`,
    [first.id, first.participantId, second.id, second.participantId]);
    if (rowCount !== 2) throw unavailableRecord();
    const { rows: [existing] } = await transaction.query<{ id: string }>(`SELECT id FROM identity_recovery_cases
      WHERE workspace_id = $1 AND participant_a = $2 AND participant_b = $3 AND disposition IS NULL`, [workspaceId, ...pair]);
    if (existing) return existing.id;
    const id = `recovery_${randomUUID()}`;
    await transaction.query('INSERT INTO identity_recovery_cases (id, workspace_id, participant_a, participant_b) VALUES ($1,$2,$3,$4)',
      [id, workspaceId, ...pair]);
    await transaction.query(`INSERT INTO identity_recovery_proofs (recovery_id, participant_id, identity_id) VALUES ($1,$2,$3),($1,$4,$5)`,
      [id, first.participantId, first.id, second.participantId, second.id]);
    return id;
  });
}

async function caseById(db: Executor, workspace: string, id: string, lock = false) {
  const { rows: [record] } = await db.query<CaseRow>(`SELECT * FROM identity_recovery_cases WHERE workspace_id = $1 AND id = $2
    ${lock ? 'FOR UPDATE' : ''}`, [workspace, id]);
  if (!record) throw unavailableRecord();
  return record;
}

async function proofsFor(db: Executor, id: string, lock = false) {
  const { rows } = await db.query<ProofRow>(`SELECT p.participant_id, i.provider, p.verified_at, p.expires_at, CASE WHEN i.restore_detached THEN COALESCE(i.revoked_at,i.linked_at) ELSE i.revoked_at END AS revoked_at
    FROM identity_recovery_proofs p JOIN participant_identities i ON i.id = p.identity_id
    WHERE p.recovery_id = $1 AND i.participant_id = p.participant_id ORDER BY p.participant_id ${lock ? 'FOR SHARE OF i' : ''}`, [id]);
  return rows;
}

function stage(record: CaseRow, proofs: ProofRow[], now: Date): State {
  if (record.disposition) return 'resolved';
  return proofs.length === 2 && proofs.every((proof) => isFresh(proof, now)) ? 'review_ready' : 'proof_required';
}

async function impactsFor(publishing: Pick<PublishingDataAccess, 'readProjection'>, db: Executor, workspace: string, record: CaseRow): Promise<Impact[]> {
  if (record.disposition) return record.disposition.impacts;
  const participants = [record.participant_a, record.participant_b];
  const ballots = await ballotParticipationPresent(publishing, db, workspace, participants);
  const { rows: [presence] } = await db.query<{ memberships: boolean; grants: boolean; documents: boolean }>(`SELECT
    (EXISTS (SELECT 1 FROM memberships WHERE workspace_id = $1 AND participant_id = ANY($2)) OR
     EXISTS (SELECT 1 FROM membership_representations r JOIN memberships m ON m.id = r.membership_id
       WHERE m.workspace_id = $1 AND r.participant_id = ANY($2))) AS memberships,
    (EXISTS (SELECT 1 FROM authority_grants WHERE workspace_id = $1 AND participant_id = ANY($2)) OR
     EXISTS (SELECT 1 FROM agent_grants WHERE workspace_id = $1 AND sponsor_id = ANY($2))) AS grants,
    EXISTS (SELECT 1 FROM ${publishing.readProjection('edition')} e JOIN ${publishing.readProjection('document')} b ON b.id = e.document_id
      WHERE b.workspace_id = $1 AND e.author_id = ANY($2)) AS documents`, [workspace, participants]);
  const values = [presence.memberships, ballots, presence.grants, presence.documents];
  return recoveryKinds.map((kind, index) => ({ kind, state: values[index] ? 'present' : 'none' }));
}

export async function accountRecoveries(db: Executor, actor: Principal, now = recoveryTime()) {
  const { rows } = await db.query<CaseRow>(`SELECT * FROM identity_recovery_cases WHERE workspace_id = $1
    AND $2 IN (participant_a, participant_b) ORDER BY id`, [actor.workspaceId, actor.id]);
  return Promise.all(rows.map(async (record) => {
    const proofs = await proofsFor(db, record.id);
    return { id: record.id, state: stage(record, proofs, now),
      proofRequired: !record.disposition && proofs.some((proof) => proof.participant_id === actor.id && !isFresh(proof, now)) };
  }));
}

export async function mayProveRecovery(db: Executor, actor: Principal, id: string, provider: IdentityProvider) {
  const record = await caseById(db, actor.workspaceId, id, true);
  const pair = await proofsFor(db, id, true);
  if (record.disposition || !pair.some((proof) => proof.participant_id === actor.id && proof.provider === provider && !proof.revoked_at)) {
    throw unavailableRecord();
  }
}

export async function recordRecoveryProof(pool: Pool, actor: Principal, id: string, provider: IdentityProvider, issuer: string, claims: IdentityProof, now = recoveryTime()) {
  const subject = verifiedSubject(provider, claims);
  if (!subject) return false;
  return inTransaction(pool, async (transaction) => {
    await mayProveRecovery(transaction, actor, id, provider);
    const { rowCount } = await transaction.query(`UPDATE identity_recovery_proofs p SET verified_at = $6, expires_at = $7
      FROM participant_identities i WHERE p.recovery_id = $1 AND p.participant_id = $2 AND p.identity_id = i.id
        AND i.provider = $3 AND i.issuer = $4 AND i.subject = $5 AND i.revoked_at IS NULL AND NOT i.restore_detached`,
    [id, actor.id, provider, issuer, subject, now, new Date(now.getTime() + proofLifetime)]);
    if (!rowCount) return false;
    await transaction.query('UPDATE identity_recovery_cases SET revision = revision + 1 WHERE id = $1', [id]);
    return true;
  });
}

async function projectProvenAccount(db: Executor, viewer: Principal, proof: ProofRow) {
  const displayName = participantName(proof.participant_id);
  if (!scopedCapability(viewer, 'membership:admin', null)) return displayName ? { displayName } : undefined;
  const holder = { ...viewer, id: proof.participant_id };
  const memberships = await accountMemberships(db, holder);
  const { membershipParticipation, membershipAffiliations } = await accountMembershipParticipation(db, holder, memberships);
  const capacities = new Map(membershipParticipation.map(({ membershipId, capacity }) => [membershipId, capacity]));
  const holdings = memberships.flatMap((membership) => {
    const capacity = capacities.get(membership.id);
    return capacity ? [{ class: membership.class, state: membership.state, capacity,
      ...(membership.organizationName && { organizationName: membership.organizationName }) }] : [];
  });
  for (const affiliation of membershipAffiliations) holdings.push({ class: affiliation.class, state: 'active',
    capacity: 'affiliation_only', organizationName: affiliation.organizationName });
  return { ...(displayName && { displayName }), holdings };
}

async function projectCase(publishing: Pick<PublishingDataAccess, 'readProjection'>, db: Executor, workspace: string, record: CaseRow, now: Date, viewer?: Principal) {
  const proofs = await proofsFor(db, record.id);
  const presented = await Promise.all(proofs.map(async (proof) => {
    const accountSummary = viewer && isFresh(proof, now) ? await projectProvenAccount(db, viewer, proof) : undefined;
    return { participantId: proof.participant_id, provider: proof.provider,
      verifiedAt: proof.verified_at?.toISOString() ?? null, expiresAt: proof.expires_at?.toISOString() ?? null,
      ...(accountSummary && { accountSummary }) };
  }));
  return { id: record.id, state: stage(record, proofs, now), revision: record.revision, impacts: await impactsFor(publishing, db, workspace, record),
    proofs: presented,
    disposition: record.disposition && { decision: record.disposition.decision, actorId: record.disposition.actorId,
      reason: record.disposition.reason, recordedAt: record.disposition.recordedAt },
    path: sitePath('admin-identity-recovery', { recoveryId: record.id }) };
}

export async function getIdentityRecovery(publishing: Pick<PublishingDataAccess, 'readProjection'>, db: Executor, actor: Principal, id: string, now = recoveryTime()) {
  if (actor.kind !== 'human' || !scopedCapability(actor, 'identity:admin', null)) throw unavailableRecord();
  return projectCase(publishing, db, actor.workspaceId, await caseById(db, actor.workspaceId, id), now, actor);
}

export async function listIdentityRecoveries(publishing: Pick<PublishingDataAccess, 'readProjection'>, db: Executor, actor: Principal, input: PageInput, now = recoveryTime()) {
  return membershipPage(db, actor, input, ['identity-recoveries'], async (after, limit) => {
    const { rows } = await db.query<CaseRow>(`SELECT * FROM identity_recovery_cases
      WHERE workspace_id = $1 AND id COLLATE "C" > $2 ORDER BY id COLLATE "C" LIMIT $3`, [actor.workspaceId, after, limit]);
    return Promise.all(rows.map((record) => projectCase(publishing, db, actor.workspaceId, record, now)));
  });
}

type Resolution = { expectedRevision: number; decision: Choice; reason: string; reviewedCategories: Kind[] };

export async function resolveIdentityRecovery(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'readProjection'>, pool: Pool, actor: Principal, id: string, input: Resolution, key: string, now = recoveryTime()) {
  const reviewed = [...input.reviewedCategories].sort();
  if (reviewed.length !== recoveryKinds.length || recoveryKinds.some((kind) => !reviewed.includes(kind))) throw invalid('Review every affected category.');
  const reason = requireReason(input.reason);
  return commitIntent(publishing, pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'recordIdentityRecoveryDisposition', targetId: id, idempotencyKey: key,
    normalizedInput: { ...input, reviewedCategories: reviewed, reason },
  }, {
    async authorize(transaction) { await caseById(transaction, actor.workspaceId, id, true); },
    async execute(transaction) {
      const record = await caseById(transaction, actor.workspaceId, id, true);
      checkRevision(record.revision, input.expectedRevision);
      if (stage(record, await proofsFor(transaction, id, true), now) !== 'review_ready') throw conflict('Both recorded accounts need fresh provider proof.');
      const disposition: Disposition = { decision: input.decision, actorId: actor.id, reason, recordedAt: now.toISOString(),
        reviewedCategories: reviewed, impacts: await impactsFor(publishing, transaction, actor.workspaceId, record) };
      await transaction.query('UPDATE identity_recovery_cases SET disposition = $2, revision = revision + 1 WHERE id = $1', [id, JSON.stringify(disposition)]);
      return projectCase(publishing, transaction, actor.workspaceId, { ...record, disposition, revision: record.revision + 1 }, now);
    },
  });
}
