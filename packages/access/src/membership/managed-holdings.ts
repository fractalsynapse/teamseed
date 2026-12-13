import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import type { BylawCitation } from './admission-policy.ts';
import type { AdmissionMode } from './chamber-registry.ts';
import { type MembershipRow, projectMembership } from './memberships.ts';
import { conflict, lockHolder, namedOrganization } from './records.ts';

export async function pendingManagedHolding(transaction: PoolClient, input: {
  workspaceId: string; class: string; participantId: string; organizationId: string | null; name: string; admissionMode: AdmissionMode; admissionBylaw?: BylawCitation; at: Date;
}) {
  const { workspaceId, class: key, participantId, organizationId, admissionMode, at } = input;
  await lockHolder(transaction, workspaceId, 'managed-holding', key, organizationId ?? participantId);
  const { rows: [existing] } = await transaction.query<MembershipRow>(`SELECT * FROM memberships
    WHERE workspace_id = $1 AND class = $2 AND (($4::text IS NULL AND organization_id IS NULL AND participant_id = $3)
      OR organization_id = $4) FOR UPDATE`, [workspaceId, key, participantId, organizationId]);
  const organizationName = await namedOrganization(transaction, workspaceId, organizationId);
  if (existing && (existing.participant_id !== participantId || existing.state !== 'pending' || existing.source !== 'teamseed_invitation')) {
    throw conflict('The holder already has a recorded membership.');
  }
  const row = existing ?? (await transaction.query<MembershipRow>(`INSERT INTO memberships
    (id, workspace_id, participant_id, class, organization_id, state, source, admission_mode, pending_since, updated_at, admission_bylaw)
    VALUES ($1,$2,$3,$4,$5,'pending','teamseed_invitation',$6,$7,$7,$8) RETURNING *`,
  [`mem_${randomUUID()}`, workspaceId, participantId, key, organizationId, admissionMode, at, input.admissionBylaw ?? null])).rows[0];
  return projectMembership({ ...row, organization_name: organizationName, chamber_name: input.name });
}
