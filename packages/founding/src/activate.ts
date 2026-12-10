import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { sitePath } from '../../contracts/src/site.ts';
import { recordFoundingEdition } from '../../knowledge/src/founding-editions.ts';
import { appendWorkEvent } from '../../runtime/src/work-events.ts';
import type { CompleteDraft, FoundingReceipt } from './model.ts';
import type { FoundingIdentity } from './proof.ts';

const founderAuthority = [
  'workspace:read', 'search:read', 'knowledge:read', 'knowledge:draft', 'knowledge:export',
  'authority:admin', 'membership:admin', 'identity:admin', 'chambers:read', 'policies:read', 'policies:evaluate',
  'proposals:read', 'proposals:draft', 'proposals:submit', 'proposals:review', 'arguments:read', 'arguments:moderate',
  'ballots:read', 'ballots:manage', 'ballots:finalize', 'decisions:read', 'audit:read', 'agents:manage',
  'publication:manage', 'publication:withdraw', 'progress:read', 'progress:manage', 'progress:update',
];

export async function activateFoundingDraft(db: PoolClient, workspaceId: string, draft: CompleteDraft, identity: FoundingIdentity) {
  const participantId = `participant_${randomUUID()}`;
  const identityId = `identity_${randomUUID()}`;
  const { rows: [{ at }] } = await db.query<{ at: Date }>('SELECT date_trunc(\'milliseconds\', clock_timestamp()) AS at');
  await db.query('INSERT INTO workspace_participants (id, workspace_id, display_name) VALUES ($1,$2,$3)',
    [participantId, workspaceId, identity.display_name]);
  await db.query(`INSERT INTO participant_identities (id, participant_id, provider, issuer, subject, linked_at)
    VALUES ($1,$2,'teamseed',$3,$4,$5)`, [identityId, participantId, identity.issuer, identity.subject, at]);
  await db.query(`INSERT INTO authority_grants (id, workspace_id, participant_id, capabilities, issued_by, reason, issued_at)
    VALUES ($1,$2,$3,$4,$3,'Recorded founding setup',$5)`, [`authority_${randomUUID()}`, workspaceId, participantId, founderAuthority, at]);
  await db.query(`UPDATE workspaces SET name = $2, public_reader_mode = 'built_in', revision = revision + 1 WHERE id = $1`,
    [workspaceId, draft.organizationName]);
  for (const chamber of draft.chambers) {
    await db.query(`WITH saved AS (
      INSERT INTO workspace_chambers (workspace_id, id, class, name, source, admission_mode, updated_at)
      VALUES ($1,$2,$3,$4,'teamseed_invitation',$5,$6) RETURNING *
    ) INSERT INTO chamber_revisions (workspace_id, class, revision, name, state, admission_mode, recorded_at, actor_id)
      SELECT workspace_id, class, revision, name, state, admission_mode, updated_at, $7 FROM saved`,
    [workspaceId, `chamber_${chamber.class}`, chamber.class, chamber.name, chamber.admissionMode, at, participantId]);
  }
  const bylaws = await recordFoundingEdition(db, workspaceId, participantId, at, 'bylaw', draft.bylaws);
  const policy = await recordFoundingEdition(db, workspaceId, participantId, at, 'policy', draft.policy.document, draft.policy.rules);
  await db.query('INSERT INTO cooperative_voting_policies (workspace_id, document_id) VALUES ($1,$2)', [workspaceId, policy.documentId]);
  const receipt: FoundingReceipt = { id: `founding_${randomUUID()}`, organizationName: draft.organizationName, recordedAt: at.toISOString(),
    recordedById: participantId, recordedBy: identity.display_name, workspacePath: sitePath('workspace'),
    invitationPath: `${sitePath('admin-memberships')}?view=invitations&new=1`, bylaws, policy };
  await appendWorkEvent(db, workspaceId, participantId, { event: 'installation.founded', result: 'completed',
    documentId: policy.documentId, target: { kind: 'document', id: policy.documentId, versionId: policy.versionId } });
  await db.query(`UPDATE installation_founding SET state = 'completed', receipt = $2, founder_identity_id = $3
    WHERE workspace_id = $1`, [workspaceId, receipt, identityId]);
  return receipt;
}
