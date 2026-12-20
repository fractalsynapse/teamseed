import { readFile } from 'node:fs/promises';
import { expect } from '@playwright/test';
import { provisionNeutralOperator, provisionNeutralParticipant } from '../../acceptance/neutral-fixture.ts';
import { readCatalog } from '../catalog.mts';
import { sql } from '../db.mts';
import { showThreeUnread } from '../notice-count-fixture.mts';
import { withProfileNames } from '../profile-names.ts';
import { evaluatePage, writeReport } from '../report.mts';
import { visualEnvironment } from '../session.mts';
import { signInRiverbend } from './riverbend-ballot-fixture.mts';
import { verify } from './screen.mts';

visualEnvironment();
const riverbend = process.env.TEAMSEED_AUDIT_FIXTURE !== 'fractalsynapse' && process.env.TEAMSEED_ORGANIZATION_NAME === 'Riverbend Cooperative';
if (!riverbend && process.env.TEAMSEED_AUDIT_FIXTURE !== 'fractalsynapse') throw new Error('Select a Phase 2 audit profile.');
const phaseTwo = 'docs/split-mockups/phase-2/work/admin/admin-';
const path = '/work/admin';
const pending = riverbend ? 'mem_delivery_northline' : 'parity_admin_oldest';
const newer = 'parity_admin_newer';
const priorityName = riverbend ? 'Admission to review' : 'Investor admission to review';
const eligible = page => page.getByRole('region', { name: priorityName, exact: true });
const destinations = page => page.getByRole('navigation', { name: 'Cooperative administration' });

if (riverbend) {
  sql(`
    INSERT INTO workspace_chambers (workspace_id,id,class,name,source,admission_mode,updated_at)
    SELECT workspace_id,'chamber_delivery-partners','delivery-partners','Delivery partners','teamseed_invitation',
      'recorded_governance_decision','2026-12-07T15:00:00Z' FROM installation_workspace;
    INSERT INTO membership_organizations (id,workspace_id,name)
    SELECT 'org_delivery_northline',workspace_id,'Northline Logistics' FROM installation_workspace;
    INSERT INTO memberships (id,workspace_id,participant_id,organization_id,class,state,source,admission_mode,pending_since)
    SELECT '${pending}',workspace_id,'visual-riverbend-applicant','org_delivery_northline','delivery-partners','pending','teamseed_invitation',
      'recorded_governance_decision','2026-12-08T15:00:00Z' FROM installation_workspace;
    INSERT INTO memberships (id,workspace_id,participant_id,class,state,source,admission_mode,pending_since)
    SELECT '${newer}',workspace_id,'visual-riverbend-second-applicant','delivery-partners','pending','teamseed_invitation',
      'recorded_governance_decision','2026-12-09T15:00:00Z' FROM installation_workspace;
  `);
} else {
  sql(`INSERT INTO memberships(id,workspace_id,participant_id,class,state,source,pending_since)
  SELECT fixture.id,m.workspace_id,fixture.participant,'investor','pending','investor_admission',fixture.since::timestamptz
  FROM memberships m CROSS JOIN (VALUES
    ('${pending}','visual-admin-maya','2020-01-01 12:00:00Z'),
    ('${newer}','visual-admin-second-applicant','2020-02-01 12:00:00Z')) fixture(id,participant,since)
  WHERE m.id='mem_fixture_investor';`);
  showThreeUnread('governance-operator', 'doc_cooperative_voting_policy', 'ver_cooperative_voting_policy_1');
}
let prior = [];
function restorePending() {
  if (prior.length) sql(`UPDATE memberships SET state='pending' WHERE id IN (${prior.map(id => `'${id}'`).join(',')})`);
  prior = [];
}

const pendingState = {
  role: 'operator', path, viewportCapture: true,
  async check(page, { width }) {
    await expect(eligible(page)).toContainText(riverbend
      ? 'Northline Logistics · Delivery partners · Pending admission' : 'Maya Ortiz · Pending admission');
    await expect(eligible(page).getByRole('link', { name: 'Review membership' })).toHaveAttribute('href', path + '/memberships/' + pending);
    await expect(destinations(page).getByRole('listitem')).toHaveCount(8);
    await expect(destinations(page).getByRole('link', { name: 'Chambers', exact: true })).toHaveAttribute('href', path + '/chambers');
    await expect(destinations(page).getByRole('link', { name: 'Organization settings' })).toHaveAttribute('href', path + '/organization');
    await expect(destinations(page).getByRole('link', { name: 'Publications', exact: true })).toHaveAttribute('href', path + '/publications');
    await expect(destinations(page).getByRole('link', { name: 'Manage publication records' })).toHaveAttribute('href', path + '/publications?manage=1');
    if (width === 390) expect((await page.getByRole('button', { name: /Menu$/ }).boundingBox()).height).toBe(44);
  },
  async after(page, { width }) {
    if (width === 390) {
      const menu = page.getByRole('button', { name: /Menu$/ });
      await menu.click();
      await expect(menu).toHaveAttribute('aria-expanded', 'true');
      await menu.click();
      await expect(menu).toHaveAttribute('aria-expanded', 'false');
    }
    await eligible(page).getByRole('link', { name: 'Review membership' }).click();
    await expect(page).toHaveURL(path + '/memberships/' + pending);
    await expect(page.getByRole('heading', { name: riverbend ? 'Northline Logistics' : 'Maya Ortiz', exact: true })).toBeVisible();
    await page.goBack();
    await destinations(page).getByRole('link', { name: 'Manage publication records' }).click();
    await expect(page).toHaveURL(path + '/publications?manage=1');
    await page.goBack();
    await destinations(page).getByRole('link', { name: 'Chambers', exact: true }).click();
    await expect(page).toHaveURL(path + '/chambers');
    await expect(page.getByRole('heading', { name: 'Chambers', exact: true })).toBeVisible();
  },
};
const reference = riverbend ? 'neutral' : 'legacy';
const phaseTwoCase = { ...pendingState, viewportCapture: false, state: riverbend ? 'riverbend' : 'fractal',
  mockup: { 1440: phaseTwo + reference + '.png', 390: phaseTwo + reference + '-mobile.png' } };
const emptyQueue = {
  state: 'without-pending-admissions', role: 'operator', path,
  before() {
    const source = riverbend ? 'teamseed_invitation' : 'investor_admission';
    const filter = `source='${source}' AND state='pending'`;
    prior = JSON.parse(sql(`SELECT coalesce(json_agg(id),'[]') FROM memberships WHERE ${filter}`));
    sql(`UPDATE memberships SET state='declined' WHERE ${filter}`);
  },
  async check(page) {
    await expect(eligible(page)).toHaveCount(0);
    await expect(destinations(page).getByRole('listitem')).toHaveCount(8);
    await expect(destinations(page).getByRole('link', { name: 'Chambers', exact: true })).toBeVisible();
  },
  after: restorePending,
};

if (riverbend) {
  const operator = await provisionNeutralOperator();
  const authority = await provisionNeutralParticipant({ firstName: 'Taylor', lastName: 'Reed' });
  const applicant = await provisionNeutralParticipant({ firstName: 'Maya', lastName: 'Ortiz' });
  const people = { operator, 'authority administrator': authority, applicant };
  sql(`INSERT INTO authority_grants (id, workspace_id, participant_id, capabilities, issued_by, reason)
    SELECT 'authority_riverbend_directory', workspace_id, '${authority.participantId}', ARRAY['authority:admin'], 'audit-fixture', 'Disposable audit'
    FROM installation_workspace;`);
  const rows = await verify({ slug: 'administration', variant: 'riverbend-pending-admission', desktopContext: true, mobileHeight: 1300,
    authenticate: (page, destination, role) => signInRiverbend(page, destination, people[role]),
    cases: [phaseTwoCase, emptyQueue,
      { state: 'authority-only', role: 'authority administrator', path, async check(page) {
        await expect(destinations(page).getByRole('link')).toHaveText(['Authority →', 'Organization settings →', 'Chambers →']);
        await expect(eligible(page)).toHaveCount(0);
        expect((await page.request.get('/api/v1/admin/memberships?state=pending&order=oldest_pending&limit=1')).status()).toBe(403);
      } },
      { state: 'unauthorized', role: 'applicant', path, status: 404, async check(page) {
        await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
        await expect(destinations(page)).toHaveCount(0);
      } },
    ],
  });
  const entry = (await readCatalog()).find(page => page.id === 'administration');
  const screens = entry.screens.filter(({ file }) => Object.values(phaseTwoCase.mockup).includes(file));
  expect(screens).toHaveLength(2);
  const exceptions = JSON.parse(await readFile('tests/visual/exceptions.json', 'utf8'));
  const report = evaluatePage({ ...entry, screens }, rows, true, exceptions);
  await writeReport([report]);
  if (!report.closes) process.exitCode = 1;
} else await withProfileNames({ 'governance-operator': 'Jordan Rivera', 'visual-admin-maya': 'Maya Ortiz' }, () => verify({
  slug: 'administration', variant: 'fractal-synapse-profile', desktopContext: true, mobileHeight: 1300,
  cases: [
    phaseTwoCase,
    emptyQueue,
    ...['employee', 'applicant'].map(role => ({ state: 'unauthorized', role, path, status: 404, async check(page) {
      await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
    }})),
  ],
}));
