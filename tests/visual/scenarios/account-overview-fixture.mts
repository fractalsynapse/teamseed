import { expect } from '@playwright/test';
import { sql } from '../db.mts';
import { withReferenceTime } from '../reference-time.mts';
import { ballotFixture, proposalFixture } from './governance-fixture.mts';

export const participant = 'employee-author';
export const customerMembership = 'mem_visual_account_customer';
export const investorMembership = 'mem_visual_account_investor';
export const organization = 'Northline Systems';
const orgId = 'org_fixture_supplier';
const strategy = 'doc_visual_account_supplier';
const version = 'ver_visual_account_supplier_3';
const evidence = 'visual_account_overview';
const preferenceTopics = ['ballot', 'decision', 'publication', 'progress_update', 'membership'];
const opensAt = '2026-12-04T14:00:00.000Z';
const closesAt = '2026-12-15T22:00:00.000Z';
export const overviewAt = '2026-12-04T17:00:00.000Z';

export function signInMethods(page) {
  return page.getByRole('region', { name: 'Sign-in methods' });
}

export async function linkSecondaryPlatfolio(page) {
  await signInMethods(page).getByRole('button', { name: 'Link Platfolio', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Verify your Platfolio sign-in' })).toBeFocused();
  await page.getByRole('button', { name: 'Continue with Platfolio' }).click();
  await expect(page).toHaveURL(/\/realms\/platfolio-local\//);
  await page.getByLabel('Username or email').fill('secondary-fixture');
  await page.getByLabel('Password', { exact: true }).fill('local-secondary-fixture');
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page.getByRole('status')).toContainText('Platfolio is linked');
}

export function seedOverviewDraft() {
  const supplierActivity = Buffer.from(sql("SELECT snapshot FROM platfolio_membership_activity WHERE membership_id='mem_fixture_supplier'")).toString('base64');
  const platfolio = JSON.parse(sql(`SELECT json_build_object('id', id, 'linkedAt', linked_at)
    FROM participant_identities WHERE participant_id='${participant}' AND provider='platfolio' AND revoked_at IS NULL`));
  expect(platfolio.id).toMatch(/^[a-z0-9_-]+$/);
  expect(platfolio.linkedAt).toMatch(/^\d{4}-/);
  sql(`BEGIN;
    UPDATE participant_identities SET linked_at='2026-12-04T12:00:00Z' WHERE id='${platfolio.id}';
    INSERT INTO documents (id, workspace_id, document_type, title, visibility)
      SELECT '${strategy}', workspace_id, document_type, title, 'organization'
      FROM documents WHERE id='doc_supplier_onboarding';
    INSERT INTO document_editions (id, document_id, number, author_id, created_at, content)
      SELECT '${version}', '${strategy}', number, author_id, created_at, jsonb_set(content,'{measureTargets}','[]')
      FROM document_editions WHERE id='ver_supplier_onboarding_3';
    WITH fixture(document_id,version_id,decision_id,effective_at) AS (SELECT document_id, id, 'decision_visual_account_supplier_3', created_at FROM document_editions WHERE id='${version}'), pinned AS (INSERT INTO effective_editions (document_id, version_id, effective_at) SELECT document_id::text, version_id::text, effective_at::timestamptz FROM fixture ON CONFLICT(version_id) DO NOTHING RETURNING version_id) INSERT INTO edition_effective_evidence (version_id, decision_id) SELECT pinned.version_id, fixture.decision_id::text FROM pinned JOIN fixture ON fixture.version_id=pinned.version_id WHERE fixture.decision_id IS NOT NULL ON CONFLICT(version_id) DO NOTHING;
    INSERT INTO verified_organization_roles (organization_id, participant_id, evidence_ref, verified_at, verified_source)
      VALUES ('${orgId}', '${participant}', '${evidence}', '2026-12-04T13:00:00Z', 'platfolio');
    INSERT INTO membership_representations (id, membership_id, organization_id, participant_id, created_by, reason, created_at)
      VALUES ('repr_visual_account_supplier', 'mem_fixture_supplier', '${orgId}', '${participant}',
        'local-fixtures', 'Supplier representative at the opening of the fixture ballot.', '2026-12-04T13:00:00Z');
    UPDATE platfolio_membership_activity SET snapshot=jsonb_set(snapshot,'{level,label}','"Level 2"')
      WHERE membership_id='mem_fixture_supplier';
  COMMIT;`);
  return { supplierActivity, platfolio };
}

export async function openSupplierBallot(author, operator) {
  const candidate = await proposalFixture(author, operator, { documentId: strategy, title: 'Supplier onboarding' });
  expect(candidate.version.number).toBe(4);
  const effective = sql("SELECT effective_at FROM memberships WHERE id='mem_fixture_employee'");
  expect(effective).toMatch(/^\d{4}-/);
  sql("UPDATE memberships SET effective_at='2026-12-04T14:01:00Z' WHERE id='mem_fixture_employee'");
  try {
    return await withReferenceTime(opensAt, async () => {
      const ballot = await ballotFixture(operator, candidate, closesAt, opensAt);
      const detail = await author.read('getBallot', { ballotId: ballot.id });
      expect(detail.ballot).toMatchObject({ state: 'open', opensAt, closesAt });
      expect(detail.slots.map(({ class: chamber, representedName, state }) => ({ chamber, representedName, state })))
        .toEqual([{ chamber: 'supplier', representedName: organization, state: 'eligible' }]);
      return ballot;
    });
  } finally {
    sql(`UPDATE memberships SET effective_at='${effective}' WHERE id='mem_fixture_employee'`);
  }
}

export function addCustomerAfterOpening() {
  sql(`BEGIN;
    INSERT INTO memberships (id, workspace_id, participant_id, class, organization_id, state, source, effective_at)
      SELECT '${customerMembership}', workspace_id, '${participant}', 'customer', '${orgId}', state, source, '2026-12-04T15:00:00Z'
      FROM memberships WHERE id='mem_fixture_customer';
    INSERT INTO platfolio_membership_activity (membership_id, sync_state, checked_at, as_of, snapshot)
      SELECT '${customerMembership}', sync_state, checked_at, as_of, jsonb_set(snapshot,'{level,label}','"Level 1"')
      FROM platfolio_membership_activity WHERE membership_id='mem_fixture_customer';
    INSERT INTO membership_representations (id, membership_id, organization_id, participant_id, created_by, reason, created_at)
      VALUES ('repr_visual_account_customer', '${customerMembership}', '${orgId}', '${participant}',
        'local-fixtures', 'Customer representation started after the fixture ballot opened.', '2026-12-04T15:00:00Z');
  COMMIT;`);
}

export function showInvestorHolding(show) {
  sql(show ? `INSERT INTO memberships (id, workspace_id, participant_id, class, state, source, effective_at)
    SELECT '${investorMembership}', workspace_id, '${participant}', 'investor', 'active', 'investor_admission', '2026-12-04T16:00:00Z'
    FROM memberships WHERE id='mem_fixture_employee';` : `DELETE FROM memberships WHERE id='${investorMembership}'`);
}

export async function withOverviewPreferences(author, use) {
  const initial = await author.read('getNoticePreferences');
  await author.write('saveNoticePreferences', { enabledTopics: preferenceTopics }, {}, 200, 'PUT');
  try {
    await use(preferenceTopics);
  } finally {
    await author.write('saveNoticePreferences', initial, {}, 200, 'PUT');
  }
}

export function clearOverviewRows({ supplierActivity, platfolio }) {
  sql(`BEGIN;
    DELETE FROM notice_reads WHERE event_id IN (SELECT id FROM work_events WHERE document_id='${strategy}');
    DELETE FROM work_events WHERE document_id='${strategy}';
    DELETE FROM ballot_participation WHERE ballot_id IN (SELECT id FROM ballots WHERE document_id='${strategy}');
    DELETE FROM ballot_seats WHERE ballot_id IN (SELECT id FROM ballots WHERE document_id='${strategy}');
    DELETE FROM ballots WHERE document_id='${strategy}';
    DELETE FROM proposal_candidates WHERE document_id='${strategy}';
    DELETE FROM proposals WHERE document_id='${strategy}';
    DELETE FROM effective_editions WHERE document_id='${strategy}';
    DELETE FROM document_editions WHERE document_id='${strategy}';
    DELETE FROM documents WHERE id='${strategy}';
    DELETE FROM membership_representations WHERE id IN ('repr_visual_account_supplier','repr_visual_account_customer');
    DELETE FROM platfolio_membership_activity WHERE membership_id='${customerMembership}';
    DELETE FROM memberships WHERE id IN ('${customerMembership}','${investorMembership}');
    DELETE FROM verified_organization_roles WHERE evidence_ref='${evidence}';
    UPDATE participant_identities SET linked_at='${platfolio.linkedAt}' WHERE id='${platfolio.id}';
    UPDATE platfolio_membership_activity SET snapshot=convert_from(decode('${supplierActivity}','base64'),'UTF8')::jsonb
      WHERE membership_id='mem_fixture_supplier';
  COMMIT;`);
}
