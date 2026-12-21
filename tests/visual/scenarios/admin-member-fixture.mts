import { expect } from '@playwright/test';
import { sql } from '../db.mts';
import { showThreeUnread } from '../notice-count-fixture.mts';
import { finalizeDocumentAdoption } from './document-adoption-fixture.mts';
import { ballotFixture, proposalFixture, submitCandidate } from './governance-fixture.mts';
import { stageReviewStrategies, supplierStrategyCopies } from './proposal-review-strategies.mts';

export const profileNames = {
  'governance-operator': 'Jordan Rivera',
  'employee-author': 'Avery Chen',
  'platfolio-observer': 'Robin Shah',
  'investor-delegate': 'Devon Park',
  'visual-admin-member-leila': 'Leila Moreno',
  ...Object.fromEntries([1440, 390].flatMap(width => ['admit', 'decline'].map(choice => [applicant(width, choice), 'Maya Ortiz']))),
};
export const supplierId = 'mem_fixture_supplier';
export const robinId = 'platfolio-observer';
export const averyRepresentationId = 'repr_fixture_supplier';
export const membershipId = (width, choice) => 'visual_member_' + width + '_' + choice;

function applicant(width, choice) {
  return 'visual-admin-member-' + width + '-' + choice;
}

async function admissionDecision(browser, author, operator, holder, day) {
  const title = 'Investor admission for ' + holder;
  const document = await author.write('createDocument', { type: 'report', title }, {}, 201);
  const version = await author.write('createDocumentVersion', {
    title, baseVersionId: null, summary: 'Authorize and record the investor admission.',
    bodyMarkdown: '## Authorized decision\n\nAdmit ' + holder + ' to the investor chamber.', links: [],
  }, { documentId: document.id }, 201);
  const proposal = await submitCandidate(author, operator, {
    documentId: document.id, title, baseVersionId: null, candidateVersionId: version.id,
    rationale: 'Resolve the pending investor admission and preserve its decision evidence.',
  });
  const effectiveAt = '2026-11-' + day + 'T14:00:00.000Z';
  const earlier = new Date(new Date(effectiveAt).getTime() - 172800000).toISOString();
  return finalizeDocumentAdoption(browser, author, operator, { version, proposal }, effectiveAt, {
    opensAt: earlier, voteAt: earlier.replace('T14:00:', 'T15:00:'), closesAt: effectiveAt.replace('T14:00:', 'T13:58:'),
  });
}

function stageMembershipRecords(maya, juniper) {
  const applicants = [1440, 390].flatMap(width => ['admit', 'decline'].map(choice => [
    membershipId(width, choice), applicant(width, choice), choice === 'admit',
  ]));
  const values = applicants.map(([id, participant, evidence]) => `('${id}','${participant}',${evidence})`).join(',');
  sql(`BEGIN;
    UPDATE memberships SET effective_at='2024-03-04T12:00:00Z',updated_at='2026-12-04T13:15:00Z' WHERE id='mem_fixture_employee';
    UPDATE memberships SET effective_at='2026-11-12T14:00:00Z' WHERE id='mem_fixture_investor';
    UPDATE membership_organizations SET name='Juniper Circuit Fund' WHERE id='org_fixture_investor';
    UPDATE memberships SET organization_id='org_fixture_supplier',effective_at='2026-09-08T12:00:00Z' WHERE id='mem_fixture_customer';
    UPDATE memberships SET effective_at='2026-10-14T12:00:00Z' WHERE id='mem_fixture_supplier';
    INSERT INTO workspace_participants (id, workspace_id, display_name)
      SELECT '${robinId}', workspace_id, 'Robin Shah' FROM installation_workspace ON CONFLICT (id) DO NOTHING;
    INSERT INTO verified_organization_roles(organization_id,participant_id,evidence_ref,verified_at,verified_source)
      VALUES ('org_fixture_supplier','employee-author','visual_avery','2026-09-08T12:00:00Z','platfolio'),
        ('org_fixture_supplier','${robinId}','visual_robin','2026-09-08T12:00:00Z','platfolio'),
        ('org_fixture_investor','visual-admin-member-leila','visual_leila','2026-11-12T14:00:00Z','investor_admission');
    UPDATE verified_organization_roles SET revoked_at='2026-12-04T13:00:00Z'
      WHERE organization_id='org_fixture_supplier' AND participant_id='supplier-delegate';
    UPDATE membership_representations SET organization_id='org_fixture_supplier', participant_id='employee-author'
      WHERE id IN ('repr_fixture_supplier','repr_fixture_customer');
    UPDATE platfolio_membership_activity SET sync_state='current', snapshot=jsonb_set(snapshot,'{level,label}',to_jsonb(
      CASE WHEN membership_id='mem_fixture_supplier' THEN 'Level 2'::text ELSE 'Level 1'::text END))
      WHERE membership_id IN ('mem_fixture_supplier','mem_fixture_customer');
    INSERT INTO memberships(id,workspace_id,participant_id,class,state,source,pending_since)
      SELECT seen.id,m.workspace_id,seen.participant,'investor','pending','investor_admission','2026-11-30T14:00:00Z'
      FROM memberships m CROSS JOIN (VALUES ${values}) seen(id,participant,has_evidence)
      WHERE m.id='mem_fixture_investor';
    INSERT INTO membership_admission_evidence (membership_id,decision_id,verified_by,verified_at)
      SELECT id,'${maya.id}','governance-operator','2026-11-30T14:01:00Z'
      FROM (VALUES ${values}) seen(id,participant,has_evidence) WHERE seen.has_evidence;
    INSERT INTO membership_admission_evidence VALUES
      ('mem_fixture_investor','${juniper.id}','governance-operator','2026-11-12T14:01:00Z');
    COMMIT;`);
}

export async function stageMembershipReview(browser, author, operator) {
  const maya = await admissionDecision(browser, author, operator, 'Maya Ortiz', '30');
  const juniper = await admissionDecision(browser, author, operator, 'Juniper Circuit Fund', '12');
  stageMembershipRecords(maya, juniper);
  const { selectedVersion } = await author.read('getDocument', { documentId: 'doc_supplier_onboarding' },
    new URLSearchParams({ versionId: 'ver_supplier_onboarding_3' }));
  const copies = supplierStrategyCopies('visual_membership', ['impact']);
  stageReviewStrategies({ version: { documentId: selectedVersion.documentId }, base: selectedVersion }, copies);
  const draft = await proposalFixture(author, operator, { documentId: copies.impact.documentId, title: 'Supplier onboarding' });
  expect(draft.version.number).toBe(4);
  const ballot = await ballotFixture(operator, draft);
  showThreeUnread('governance-operator', 'doc_cooperative_voting_policy', 'ver_cooperative_voting_policy_1');
  return { maya, juniper, ballot };
}

export function resetRepresentation() {
  sql(`BEGIN;
    DELETE FROM membership_representations WHERE membership_id='${supplierId}' AND participant_id='${robinId}';
    UPDATE membership_representations SET revoked_at=NULL,revoked_by=NULL,revoke_reason=NULL,revision=1 WHERE id='${averyRepresentationId}';
    UPDATE platfolio_membership_activity SET sync_state='current' WHERE membership_id='${supplierId}';
    COMMIT;`);
}
