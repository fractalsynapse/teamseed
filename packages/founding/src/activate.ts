import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { sitePath } from '../../ui/src/site/routes.ts';
import { recordFoundingEdition } from '../../knowledge/src/founding-editions.ts';
import { appendWorkEvent } from '../../runtime/src/work-events.ts';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import type { CompleteDraft, FoundingReceipt } from './model.ts';
import { foundAdmission } from './admissions.ts';
import type { FoundingIdentity } from './proof.ts';
import { officialAnchor } from './chapter-links.ts';
import type { RecordedInputs } from './redesign-model.ts';

const founderAuthority = [
  'workspace:read', 'search:read', 'knowledge:read', 'knowledge:draft', 'knowledge:export',
  'knowledge:backup_read', 'knowledge:backup_create',
  'authority:admin', 'membership:admin', 'identity:admin', 'chambers:read', 'policies:read', 'policies:evaluate',
  'proposals:read', 'proposals:draft', 'proposals:submit', 'proposals:review', 'arguments:read', 'arguments:moderate',
  'ballots:read', 'ballots:manage', 'ballots:finalize', 'decisions:read', 'audit:read', 'agents:manage',
  'publication:manage', 'publication:withdraw', 'progress:read', 'progress:manage', 'progress:update',
];

export async function activateFoundingDraft(publishing: Pick<PublishingDataAccess, 'versions' | 'workspaces'>, db: PoolClient, workspaceId: string, draft: CompleteDraft, identity: FoundingIdentity) {
  const participantId = `participant_${randomUUID()}`;
  const identityId = `identity_${randomUUID()}`;
  const at = visualReferenceTime() ?? (await db.query<{ at: Date }>(
    "SELECT date_trunc('milliseconds', clock_timestamp()) AS at")).rows[0].at;
  await db.query('INSERT INTO workspace_participants (id, workspace_id, display_name) VALUES ($1,$2,$3)',
    [participantId, workspaceId, identity.display_name]);
  await db.query(`INSERT INTO participant_identities (id, participant_id, provider, issuer, subject, linked_at)
    VALUES ($1,$2,'teamseed',$3,$4,$5)`, [identityId, participantId, identity.issuer, identity.subject, at]);
  await db.query(`INSERT INTO authority_grants (id, workspace_id, participant_id, capabilities, issued_by, reason, issued_at)
    VALUES ($1,$2,$3,$4,$3,'Recorded founding setup',$5)`, [`authority_${randomUUID()}`, workspaceId, participantId, founderAuthority, at]);
  await publishing.workspaces.updateWorkspace(db, workspaceId, draft.organizationName, 'built_in');
  const bylaws = await recordFoundingEdition(publishing, db, workspaceId, participantId, at, 'bylaw', draft.bylaws);
  const purposeSource = { ratifiedOn: at.toISOString().slice(0, 10), ratificationReference: 'Recorded founding setup' };
  const purpose = await recordFoundingEdition(publishing, db, workspaceId, participantId, at, 'purpose', { ...purposeSource,
    title: 'Purpose', summary: 'The cooperative’s founding purpose.', bodyMarkdown: draft.purpose.bodyMarkdown });
  const objectives: RecordedInputs['objectives'] = [];
  for (const { id, title, bodyMarkdown } of draft.purpose.objectives) {
    const { documentId, versionId, path } = await recordFoundingEdition(publishing, db, workspaceId, participantId, at, 'objective',
      { ...purposeSource, title, summary: title, bodyMarkdown }, undefined,
      [{ relation: 'governed_by', target: { type: 'document', id: purpose.documentId, versionId: purpose.versionId } }]);
    objectives.push({ objectiveId: id, edition: { documentId, versionId, path } });
  }
  const chamberAdmissions: NonNullable<FoundingReceipt['chamberAdmissions']> = [];
  const chambers: RecordedInputs['chambers'] = [];
  for (const chamber of draft.chambers) {
    const chamberId = `chamber_${chamber.class}`;
    const anchors = (chamber.bylawSections ?? []).map(({ sectionId }) => ({ sectionId,
      anchor: officialAnchor(draft.book, draft.book.sections.find(item => item.id === sectionId)!) }));
    const sections = anchors.map(({ sectionId, anchor }) => ({ sectionId, path: `${bylaws.path}#${encodeURIComponent(anchor)}` }));
    const admission = foundAdmission(chamber, draft.bylaws, bylaws, participantId,
      anchors.find(item => item.sectionId === chamber.admission?.bylawSection.sectionId)?.anchor);
    chambers.push({ chamberId, class: chamber.class, name: chamber.name, sections });
    const mode = admission?.state === 'human_review'
      ? admission.requiresDecision ? 'recorded_governance_decision' : 'administrator_review'
      : chamber.admissionMode ?? null;
    await db.query(`WITH saved AS (
      INSERT INTO workspace_chambers (workspace_id, id, class, name, source, admission_mode, updated_at, admission, governing_sections)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$9,$10) RETURNING *
    ) INSERT INTO chamber_revisions (workspace_id, class, revision, name, state, admission_mode, recorded_at, actor_id, admission)
      SELECT workspace_id, class, revision, name, state, admission_mode, updated_at, $8, admission FROM saved`,
    [workspaceId, chamberId, chamber.class, chamber.name, mode ? 'teamseed_invitation' : 'unconfigured', mode, at, participantId, admission,
      JSON.stringify(sections)]);
    const state = admission?.state ?? 'human_review';
    if (state !== 'connected_system') chamberAdmissions.push({ chamberId, name: chamber.name, state, path: sitePath('admin-chamber', { chamberId }) });
  }
  const policy = await recordFoundingEdition(publishing, db, workspaceId, participantId, at, 'policy', draft.policy.document, draft.policy.rules);
  await db.query('INSERT INTO cooperative_voting_policies (workspace_id, document_id) VALUES ($1,$2)', [workspaceId, policy.documentId]);
  const receipt: FoundingReceipt = { id: `founding_${randomUUID()}`, organizationName: draft.organizationName, recordedAt: at.toISOString(),
    recordedById: participantId, recordedBy: identity.display_name, workspacePath: sitePath('workspace'),
    invitationPath: `${sitePath('admin-memberships')}?view=invitations&new=1`, bylaws, policy, chamberAdmissions,
    recordedInputs: { purposeAndObjectivesSha256: draft.purposeDigest, chamberRegistrySha256: draft.configuration.chamberRegistrySha256,
      purpose: { documentId: purpose.documentId, versionId: purpose.versionId, path: purpose.path }, objectives, chambers,
      configurationId: draft.configuration.id, configurationPath: draft.configuration.path } };
  await appendWorkEvent(db, workspaceId, participantId, { event: 'installation.founded', result: 'completed',
    documentId: policy.documentId, target: { kind: 'document', id: policy.documentId, versionId: policy.versionId } });
  await db.query(`UPDATE installation_founding SET state = 'completed', receipt = $2, founder_identity_id = $3
    WHERE workspace_id = $1`, [workspaceId, receipt, identityId]);
  return receipt;
}
