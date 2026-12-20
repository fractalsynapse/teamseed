import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { commitIntent, digestJson } from '../../../runtime/src/idempotency.ts';
import { OperationProblem, unavailableRecord } from '../../../runtime/src/problem.ts';
import type { OperationChannel } from '../../../runtime/src/operations.ts';
import type { AdmissionConnection } from '../../../runtime/src/admission-connections.ts';
import type { Principal } from '../principal.ts';
import { scopedCapability } from '../authority.ts';
import type { RecordedAdmission } from './admission-policy.ts';
import { lockChamberRegistry } from './chamber-registry.ts';
import { conflict, invalid, lockHolder, requireReason } from './records.ts';

type Holder = { holderKind: 'individual' | 'organization'; holderId: string };
type HolderInput = Holder & { evidenceRef: string };
type MappedHolder = Holder & { chamberId: string; connectionId: string; externalHolderId: string; verifiedAt: string };
type Report = { externalHolderId: string; sourceRevision: number; eligible: boolean; observedAt: string; evidenceRef: string };
type Receipt = Pick<Report, 'externalHolderId' | 'sourceRevision' | 'eligible'> & {
  id: string; chamberId: string; connectionId: string; membershipId: string | null; recordedAt: string; recordedVia: OperationChannel;
};

async function activeConnection(db: PoolClient, workspace: string, chamberId: string, connections: AdmissionConnection[]) {
  await lockChamberRegistry(db, workspace);
  const { rows: [chamber] } = await db.query<{ class: string; name: string; admission: RecordedAdmission | null }>(
    "SELECT class, name, admission FROM workspace_chambers WHERE workspace_id=$1 AND id=$2 AND state='active'", [workspace, chamberId]);
  const admission = chamber?.admission;
  if (admission?.state !== 'connected_system' || !connections.some(connection => connection.id === admission.connectionId && connection.enabled)) {
    throw unavailableRecord();
  }
  return { chamber, admission };
}

export function saveAdmissionHolder(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'readProjection'>, pool: Pool, actor: Principal, chamberId: string, externalHolderId: string,
  input: HolderInput, key: string, connections: AdmissionConnection[]) {
  const evidenceRef = requireReason(input.evidenceRef);
  return commitIntent<MappedHolder>(publishing, pool, { workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'saveChamberAdmissionHolder',
    targetId: chamberId + '/' + externalHolderId, idempotencyKey: key, normalizedInput: { ...input, evidenceRef } }, {
    async authorize(db, replay) {
      if (actor.kind !== 'human' || !scopedCapability(actor, 'membership:admin', null)) {
        throw new OperationProblem(403, 'not_authorized', 'Membership administration is required.');
      }
      const { admission } = await activeConnection(db, actor.workspaceId, chamberId, connections);
      if (replay && replay.connectionId !== admission.connectionId) throw unavailableRecord();
    },
    async execute(db) {
      const { admission } = await activeConnection(db, actor.workspaceId, chamberId, connections);
      const isPerson = input.holderKind === 'individual';
      const { rowCount } = await db.query(isPerson
        ? `SELECT 1 FROM ${publishing.readProjection('participantDirectory')} p JOIN ${publishing.readProjection('linkedIdentity')} i ON i.participant_id=p.id
            WHERE p.workspace_id=$1 AND p.id=$2 AND i.revoked_at IS NULL`
        : 'SELECT 1 FROM membership_organizations WHERE workspace_id=$1 AND id=$2', [actor.workspaceId, input.holderId]);
      if (!rowCount) throw unavailableRecord();
      const values = [actor.workspaceId, chamberId, admission.connectionId, externalHolderId] as const;
      const { rows: [existing] } = await db.query<{ holder_kind: Holder['holderKind']; holder_id: string; external_holder_id: string; verified_at: Date }>(
        `SELECT holder_kind, holder_id, external_holder_id, verified_at FROM chamber_admission_holders
          WHERE workspace_id=$1 AND chamber_id=$2 AND connection_id=$3
          AND (external_holder_id=$4 OR (holder_kind=$5 AND holder_id=$6))`, [...values, input.holderKind, input.holderId]);
      if (existing && (existing.holder_kind !== input.holderKind || existing.holder_id !== input.holderId || existing.external_holder_id !== externalHolderId)) {
        throw conflict('This external holder or Teamseed holding is already mapped.');
      }
      const verifiedAt = existing?.verified_at ?? new Date();
      if (!existing) await db.query(`INSERT INTO chamber_admission_holders
        (workspace_id,chamber_id,connection_id,external_holder_id,holder_kind,holder_id,evidence_ref,verified_by,verified_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [...values, input.holderKind, input.holderId, evidenceRef, actor.id, verifiedAt]);
      return { chamberId, connectionId: admission.connectionId, externalHolderId, holderKind: input.holderKind,
        holderId: input.holderId, verifiedAt: verifiedAt.toISOString() };
    },
    workEvent: result => ({ event: 'membership.source_holder_verified', result: 'verified', target: { kind: 'chamber', id: result.chamberId } }),
  });
}

export async function recordEligibility(publishing: Pick<PublishingDataAccess, 'commitIntent'>, pool: Pool, actor: Principal, chamberId: string, report: Report,
  channel: OperationChannel, key: string, connections: AdmissionConnection[]) {
  if (actor.kind !== 'integration') throw unavailableRecord();
  if (!Number.isSafeInteger(report.sourceRevision)) throw invalid('Enter a valid source revision.');
  const normalized = { ...report, evidenceRef: requireReason(report.evidenceRef) };
  const scope = [actor.workspaceId, chamberId, actor.id, report.externalHolderId];
  return commitIntent(publishing, pool, { workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'recordChamberEligibility',
    targetId: chamberId, idempotencyKey: key, normalizedInput: normalized }, {
    async authorize(db) {
      const { admission } = await activeConnection(db, actor.workspaceId, chamberId, connections);
      if (admission.connectionId !== actor.id) throw unavailableRecord();
      const { rowCount } = await db.query(`SELECT 1 FROM chamber_admission_holders WHERE
        workspace_id=$1 AND chamber_id=$2 AND connection_id=$3 AND external_holder_id=$4`, scope);
      if (!rowCount) throw unavailableRecord();
    },
    async execute(db): Promise<Receipt> {
      const { chamber, admission } = await activeConnection(db, actor.workspaceId, chamberId, connections);
      const { rows: [holder] } = await db.query<{ holder_kind: Holder['holderKind']; holder_id: string }>(
        `SELECT holder_kind, holder_id FROM chamber_admission_holders WHERE workspace_id=$1 AND chamber_id=$2
          AND connection_id=$3 AND external_holder_id=$4`, scope);
      const digest = digestJson(normalized);
      const { rows: [prior] } = await db.query<{ request_digest: string; receipt: Receipt }>(
        `SELECT request_digest, receipt FROM chamber_eligibility_receipts WHERE workspace_id=$1 AND chamber_id=$2
          AND connection_id=$3 AND external_holder_id=$4 AND source_revision=$5`, [...scope, report.sourceRevision]);
      if (prior) {
        if (prior.request_digest !== digest) throw conflict('This revision already has a different eligibility report.');
        return prior.receipt;
      }
      const { rowCount: newer } = await db.query(`SELECT 1 FROM chamber_eligibility_receipts WHERE workspace_id=$1
        AND chamber_id=$2 AND connection_id=$3 AND external_holder_id=$4 AND source_revision>$5 LIMIT 1`, [...scope, report.sourceRevision]);
      if (newer) throw conflict('A newer eligibility report is already recorded.');
      const at = new Date();
      if (new Date(report.observedAt) > at) throw invalid('The observation time cannot be in the future.');
      const membershipId = await updateHolding(db, actor, chamber.class, holder, report.eligible, at);
      const receipt: Receipt = { id: `eligibility_${randomUUID()}`, chamberId, connectionId: actor.id, externalHolderId: report.externalHolderId,
        sourceRevision: report.sourceRevision, eligible: report.eligible, membershipId, recordedAt: at.toISOString(), recordedVia: channel };
      await db.query(`INSERT INTO chamber_eligibility_receipts
        (workspace_id,chamber_id,connection_id,external_holder_id,source_revision,request_digest,receipt,evidence_ref,observed_at,admission_bylaw,actor_id)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [...scope, report.sourceRevision, digest, receipt, normalized.evidenceRef, report.observedAt, admission.bylaw, actor.id]);
      return receipt;
    },
  });
}

async function updateHolding(db: PoolClient, actor: Principal, chamber: string,
  holder: { holder_kind: Holder['holderKind']; holder_id: string }, eligible: boolean, at: Date) {
  const org = holder.holder_kind === 'organization' ? holder.holder_id : null;
  await lockHolder(db, actor.workspaceId, 'managed-holding', chamber, holder.holder_id);
  const { rows: [current] } = await db.query<{ id: string; source: string; admission_connection_id: string | null; state: string }>(
    `SELECT id, source, admission_connection_id, state FROM memberships WHERE workspace_id=$1 AND class=$2
      AND (($4::text IS NULL AND organization_id IS NULL AND participant_id=$3) OR organization_id=$4) FOR UPDATE`,
    [actor.workspaceId, chamber, holder.holder_id, org]);
  const state = eligible ? 'active' : 'revoked';
  if (current) {
    if (current.source !== 'connected_system' || current.admission_connection_id !== actor.id) {
      throw conflict('This holder has an existing membership from a different source.');
    }
    if (current.state !== state) await db.query(`UPDATE memberships SET state=$2, revision=revision+1, updated_at=$3 WHERE id=$1`,
      [current.id, state, at]);
    return current.id;
  }
  if (!eligible) return null;
  // The required compatibility holder key is the organization ID for an organization-only holding.
  // A person may act for that holding only through separately verified representation.
  const id = `mem_${randomUUID()}`;
  await db.query(`INSERT INTO memberships
    (id,workspace_id,class,participant_id,organization_id,state,source,admission_connection_id,effective_at,updated_at)
    VALUES ($1,$2,$3,$4,$5,'active','connected_system',$6,$7,$7)`, [id, actor.workspaceId, chamber, holder.holder_id, org, actor.id, at]);
  return id;
}
