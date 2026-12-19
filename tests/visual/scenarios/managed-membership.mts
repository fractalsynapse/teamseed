import { readFile } from 'node:fs/promises';
import { chromium, expect } from '@playwright/test';
import { completeNeutralSignIn, enterNeutralProvider, provisionNeutralParticipant } from '../../acceptance/neutral-fixture.ts';
import { readCatalog } from '../catalog.mts';
import { sql } from '../db.mts';
import { evaluatePage, writeReport } from '../report.mts';
import { visualEnvironment } from '../session.mts';
import { verify, verifyCopiedCitation } from './screen.mts';

const { origin } = visualEnvironment();
if (process.env.TEAMSEED_AUDIT_FIXTURE === 'fractalsynapse' || process.env.TEAMSEED_ORGANIZATION_NAME !== 'Riverbend Cooperative') {
  throw new Error('Run managed membership captures through the neutral visual single-stack audit.');
}

const applicant = await provisionNeutralParticipant({ firstName: 'Maya', lastName: 'Ortiz' });
const slug = 'membership-request';
const path = '/work/account/membership';
const folder = 'docs/split-mockups/phase-2/work/account/membership';
const holding = 'mem_delivery_northline';
const organization = 'Northline Logistics';
const chamber = 'Delivery partners';
const privateReason = 'Private review evidence for the exact organization holding.';
const memberSummary = 'The cooperative approved this holding for membership.';
const recordedAt = '2026-12-10T15:20:00.000Z';
const mockup = (file) => ({ 1440: `${folder}/${file}.png`, 390: `${folder}/${file}-mobile.png` });

sql(`BEGIN;
  INSERT INTO workspace_chambers (workspace_id, id, class, name, source, admission_mode, updated_at)
    SELECT workspace_id, 'chamber_delivery-partners', 'delivery-partners', '${chamber}', 'teamseed_invitation',
      'recorded_governance_decision', '2026-12-07T15:00:00Z' FROM installation_workspace;
  INSERT INTO chamber_revisions (workspace_id, class, revision, name, state, admission_mode, recorded_at)
    SELECT workspace_id, class, revision, name, state, admission_mode, updated_at FROM workspace_chambers
    WHERE class = 'delivery-partners';
  INSERT INTO membership_organizations (id, workspace_id, name)
    SELECT 'org_delivery_northline', workspace_id, '${organization}' FROM installation_workspace;
  INSERT INTO memberships (id, workspace_id, participant_id, class, organization_id, state, source,
    admission_mode, pending_since, revision, effective_at)
    SELECT '${holding}', workspace_id, '${applicant.participantId}', 'delivery-partners', 'org_delivery_northline',
      'active', 'teamseed_invitation', 'recorded_governance_decision', '2026-12-07T15:00:00Z', 2, '2026-12-08T15:00:00Z'
      FROM installation_workspace;
  INSERT INTO verified_organization_roles (organization_id, participant_id, evidence_ref, verified_at)
    VALUES ('org_delivery_northline', '${applicant.participantId}', 'managed-affiliation-key', '2026-12-07T15:00:00Z');
  INSERT INTO managed_organization_affiliations (organization_id, participant_id, evidence_reference, verified_at, verified_by)
    VALUES ('org_delivery_northline', '${applicant.participantId}', 'audit affiliation proof', '2026-12-07T15:00:00Z', 'audit');
  INSERT INTO membership_representations (id, membership_id, organization_id, participant_id, created_by, reason)
    VALUES ('rep_delivery_maya', '${holding}', 'org_delivery_northline', '${applicant.participantId}', 'audit', 'audit proof');
  INSERT INTO membership_decisions (membership_id, revision, actor_id, decision, reason, member_summary, recorded_at, chamber_name)
    VALUES ('${holding}', 2, 'audit', 'admit', '${privateReason}', '${memberSummary}', '${recordedAt}', '${chamber}');
COMMIT;`);

async function authenticate(page, destination) {
  await page.goto(destination);
  await enterNeutralProvider(page);
  await completeNeutralSignIn(page, applicant);
  await expect(page).toHaveURL(destination);
}

async function account(page) {
  const result = await page.request.get('/api/v1/me');
  expect(result.status()).toBe(200);
  return result.json();
}

let exact;
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ baseURL: origin });
  await authenticate(page, path);
  const { membershipOutcomeLinks } = await account(page);
  exact = membershipOutcomeLinks.find(({ membershipId }) => membershipId === holding);
  expect(exact?.path).toMatch(/^\/work\/account\/membership\?membershipId=mem_delivery_northline&outcomeId=outcome_[a-f0-9]{64}$/);
  const visitor = await browser.newPage({ baseURL: origin });
  await authenticate(visitor, exact.path);
  await expect(visitor.getByRole('heading', { name: 'Admission outcome' })).toBeVisible();
} finally {
  await browser.close();
}

const outcomeApi = `/api/v1/account/memberships/${holding}/outcomes/${exact.outcomeId}`;
async function checkNavigation(page, width, tabs) {
  const accountTabs = page.getByRole('navigation', { name: 'Account', exact: true });
  await expect(accountTabs.getByRole('link')).toHaveText(tabs);
  await expect(accountTabs.getByRole('link', { name: 'Membership' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('navigation', { name: 'Workspace tools' }).getByRole('link', { name: 'Notices' })).toBeVisible();
  if (width === 390) expect((await page.getByRole('button', { name: 'Menu' }).boundingBox()).height).toBeGreaterThanOrEqual(44);
}

function setRepresentation(active) {
  sql(`BEGIN;
    UPDATE memberships SET state = '${active ? 'active' : 'pending'}' WHERE id = '${holding}';
    UPDATE membership_representations SET revoked_at = ${active ? 'NULL' : 'CURRENT_TIMESTAMP'} WHERE id = 'rep_delivery_maya';
  COMMIT;`);
}

const rows = await verify({ slug, variant: 'riverbend-managed-membership', desktopContext: true, mobileHeight: 854, authenticate, cases: [
  { state: 'pending-managed-holding', role: 'verified applicant', path, mockup: mockup('member-pending'),
    before: () => setRepresentation(false),
    async check(page, { width }) {
      const session = await account(page);
      expect(session.memberships).toEqual([expect.objectContaining({ id: holding, state: 'pending', chamberName: chamber, organizationName: organization })]);
      expect(session.membershipParticipation).toEqual([{ membershipId: holding, capacity: 'affiliation_only' }]);
      expect(session.membershipOutcomeLinks).toEqual([]);
      expect((await page.request.get(outcomeApi)).status()).toBe(404);
      const card = page.getByRole('region', { name: 'Pending managed membership' });
      await expect(card.getByRole('heading', { name: organization })).toBeVisible();
      await expect(card).toContainText('Pending admission');
      await expect(card).toContainText('Your representative authority is reviewed separately.');
      await expect(page.getByRole('link', { name: 'Search' })).toHaveCount(0);
      await expect(page.getByRole('link', { name: 'Link Platfolio' })).toHaveCount(0);
      await checkNavigation(page, width, ['Overview', 'Membership']);
    },
    async after(page) {
      await page.getByRole('link', { name: 'View invitations' }).click();
      await expect(page).toHaveURL('/work/account/invitations');
      sql(`UPDATE managed_organization_affiliations SET revoked_at = CURRENT_TIMESTAMP
        WHERE organization_id = 'org_delivery_northline' AND participant_id = '${applicant.participantId}'`);
      try {
        await page.goto(path);
        await expect(page.getByRole('region', { name: 'Pending managed membership' }).getByText('Verified', { exact: true })).toHaveCount(0);
      } finally {
        sql(`UPDATE managed_organization_affiliations SET revoked_at = NULL
          WHERE organization_id = 'org_delivery_northline' AND participant_id = '${applicant.participantId}'`);
      }
    },
  },
  { state: 'admitted-managed-holding', role: 'organization representative', path: exact.path, mockup: mockup('member-outcome'),
    before: () => setRepresentation(true),
    async check(page, { width }) {
      const session = await account(page);
      expect(session.membershipParticipation).toEqual([{ membershipId: holding, capacity: 'authorized_representative' }]);
      const result = await page.request.get(outcomeApi);
      expect(result.status()).toBe(200);
      expect(await result.json()).toEqual({ id: exact.outcomeId, path: exact.path, membershipId: holding,
        decision: 'admit', recordedAt, memberSummary, chamberName: chamber });
      const card = page.getByRole('region', { name: 'Admission outcome' });
      await expect(card).toContainText(`${organization} · ${chamber}`);
      await expect(card).toContainText(memberSummary);
      await expect(card.locator('time')).toHaveAttribute('datetime', recordedAt);
      await expect(page.getByText(privateReason)).toHaveCount(0);
      await checkNavigation(page, width, ['Overview', 'Membership', 'Notices']);
    },
    async after(page) {
      await verifyCopiedCitation(page, page.getByRole('region', { name: 'Admission outcome' }), new URL(exact.path, origin).href,
        { label: 'Copy exact outcome link', confirmation: 'Outcome link copied.' });
      await page.getByRole('link', { name: 'View invitations' }).click();
      await expect(page).toHaveURL('/work/account/invitations');
      await page.goto(exact.path);
      await page.getByRole('link', { name: 'Back to membership' }).click();
      await expect(page).toHaveURL(path);
      await expect(page.getByRole('link', { name: 'Read admission decision' })).toHaveAttribute('href', exact.path);
    },
  },
] });

const entry = (await readCatalog()).find(page => page.id === slug);
const screens = entry.screens.filter(({ file }) => file.startsWith(folder + '/'));
const exceptions = JSON.parse(await readFile('tests/visual/exceptions.json', 'utf8'));
const report = evaluatePage({ ...entry, screens }, rows, true, exceptions);
await writeReport([report]);
if (!report.closes) process.exitCode = 1;
