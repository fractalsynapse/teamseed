import { chromium, expect } from '@playwright/test';
import { sql } from '../db.mts';
import { showThreeUnread } from '../notice-count-fixture.mts';
import { withProfileNames } from '../profile-names.ts';
import { session } from './governance-fixture.mts';
import { paintWorkspaceAtReferenceWidths, verify } from './screen.mts';

const path = '/work/admin/authority';
const refs = 'docs/mockups/work/admin/authority';
const mock = (desktop, mobile = desktop + '-mobile') => ({ 1440: `${refs}/${desktop}.png`, 390: `${refs}/${mobile}.png` });
const capture = { viewportCapture: true, prepareImage: paintWorkspaceAtReferenceWidths };
const grants = page => page.getByRole('region', { name: 'Human authority grants' });
const taylor = 'visual_authority_1';
const review = ['proposals:read_review', 'proposals:review'];
const created = new Map();

function stageGrants() {
  sql(`BEGIN;
    UPDATE authority_grants SET workspace_id='visual_authority_other_workspace';
    INSERT INTO authority_grants(id,workspace_id,participant_id,team_id,capabilities,issued_by,reason,revoked_at,revoked_by,revoke_reason)
      SELECT fixture.id,m.workspace_id,fixture.person,fixture.team,fixture.scopes,'governance-operator','Offered for local review.',
        CASE WHEN fixture.id='visual_authority_4' THEN '2026-11-30T14:00:00Z'::timestamptz END,
        CASE WHEN fixture.id='visual_authority_4' THEN 'governance-operator' END,
        CASE WHEN fixture.id='visual_authority_4' THEN 'Temporary assignment closed.' END
      FROM memberships m CROSS JOIN (VALUES
        ('${taylor}','platfolio-observer','team_operations',ARRAY['proposals:read_review','proposals:review']),
        ('visual_authority_2','customer-delegate',NULL,ARRAY['publication:manage']),
        ('visual_authority_3','employee-author','team_operations',ARRAY['knowledge:draft']),
        ('visual_authority_4','investor-delegate',NULL,ARRAY['identity:admin'])) fixture(id,person,team,scopes)
      WHERE m.id='mem_fixture_employee';
    COMMIT;`);
}

async function delegationChecks(operator, browser) {
  const workspace = await operator.read('getAuthorityDelegationOptions');
  expect(workspace.capabilities).toContain('publication:manage');
  expect(workspace.capabilities).not.toContain('publication:withdraw');
  expect(workspace.capabilities).not.toContain('proposals:review');
  const team = await operator.read('getAuthorityDelegationOptions', {}, new URLSearchParams({ teamId: 'team_operations' }));
  expect(team.capabilities).toEqual([...new Set(team.capabilities)].sort());
  for (const capability of review) expect(team.capabilities).toContain(capability);
  expect(team.capabilities).not.toContain('publication:manage');
  expect((await operator.page.request.get('/api/v1/admin/authority-grants/delegation-options?teamId=team_unavailable')).status()).toBe(404);
  const limited = await operator.write('createAuthorityGrant', { participantId: 'supplier-delegate', capabilities: ['authority:admin'],
    reason: 'Verify delegation for an operator with narrower authority.' }, {}, 201);
  const delegate = await session(browser, 'supplier');
  expect((await delegate.read('getAuthorityDelegationOptions')).capabilities).not.toContain('publication:manage');
  expect((await delegate.read('getAuthorityDelegationOptions', {}, new URLSearchParams({ teamId: 'team_supplier_operations' }))).capabilities)
    .not.toContain('proposals:review');
  await delegate.write('createAuthorityGrant', { participantId: 'customer-delegate', capabilities: ['publication:manage'],
    reason: 'This scope requires independently held authority.' }, {}, 403);
  await operator.write('revokeAuthorityGrant', { expectedRevision: limited.revision, reason: 'Close the delegated test assignment.' }, { grantId: limited.id });
  sql(`DELETE FROM authority_grants WHERE id='${limited.id}';`);
  return team.capabilities;
}

await withProfileNames({ 'governance-operator': 'Jordan Rivera', 'employee-author': 'Morgan Lee',
  'platfolio-observer': 'Taylor Reed', 'customer-delegate': 'Leila Park', 'investor-delegate': 'Sam Patel' }, async () => {
  stageGrants();
  const browser = await chromium.launch();
  try {
    const operator = await session(browser, 'operator');
    const permitted = await delegationChecks(operator, browser);
    showThreeUnread('governance-operator', 'doc_cooperative_voting_policy', 'ver_cooperative_voting_policy_1');
    await verify({
      slug: 'admin-authority', variant: 'catalog', desktopChromium: true, partialRaster: false, desktop: [1440, 1450], mobileHeight: 1650,
      cases: [
        { state: 'default', role: 'operator', path, mockup: mock('index', 'mobile'), ...capture, before() {
          sql(`UPDATE authority_grants SET revoked_at=NULL,revoked_by=NULL,revoke_reason=NULL,revision=1 WHERE id='${taylor}';`);
        }, async check(page) {
          await expect(grants(page).getByRole('listitem')).toHaveCount(4);
          await expect(grants(page).getByRole('heading', { name: 'Taylor Reed' })).toBeVisible();
          await expect(grants(page).getByRole('link', { name: 'Add grant' })).toHaveAttribute('href', path + '?add=1');
          await expect(grants(page).getByRole('link', { name: /^Revoke/ })).toHaveCount(3);
        }},
        { state: 'add-grant', role: 'operator', path, mockup: mock('add-grant'), ...capture, viewportCapture: false, async check(page) {
          await page.getByRole('link', { name: 'Add grant' }).click();
          const form = page.getByRole('region', { name: 'Add authority grant' });
          await form.getByRole('button', { name: 'Participant: Choose a person' }).click();
          await form.getByRole('searchbox', { name: 'Search participant options' }).fill('Morgan');
          await form.getByRole('button', { name: 'Morgan Lee', exact: true }).click();
          await form.getByRole('checkbox', { name: 'Manage publications' }).check();
          await form.getByLabel('Working group or workspace scope').selectOption('team_operations');
          await expect(form.getByRole('checkbox')).toHaveCount(permitted.length);
          await expect(form.getByRole('checkbox', { name: 'Manage publications' })).toHaveCount(0);
          await expect(form.getByRole('checkbox', { name: 'Export knowledge' })).toHaveCount(0);
          await expect(form.getByRole('checkbox', { name: 'Manage projects and measures' })).toBeVisible();
          await expect(form.getByRole('checkbox', { name: 'Read progress and measures' })).toBeVisible();
          await expect(form.getByRole('checkbox', { name: 'Record observations and progress updates' })).toBeVisible();
          await form.getByRole('checkbox', { name: 'Read proposal reviews' }).check();
          await form.getByRole('checkbox', { name: 'Review proposals', exact: true }).check();
          const reason = form.getByLabel('Reason for the grant');
          await reason.fill('Morgan is covering proposal reviews for Operations.');
          await reason.blur();
          await page.mouse.move(0, 0);
          await expect(form.getByRole('link', { name: 'Cancel' })).toHaveAttribute('href', path);
        }, async after(page, { width }) {
          const written = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/v1/admin/authority-grants');
          await page.getByRole('button', { name: 'Grant authority' }).click();
          const response = await written;
          expect(response.status(), response.ok() ? undefined : await response.text()).toBe(201);
          expect(response.request().postDataJSON()).toMatchObject({ participantId: 'employee-author', teamId: 'team_operations', capabilities: review });
          await expect(page.getByRole('status')).toContainText('Authority change recorded');
          const result = await operator.read('listAuthorityGrants', {}, new URLSearchParams({ participantId: 'employee-author' }));
          const current = result.items.find(grant => grant.state === 'active' && grant.teamId === 'team_operations' &&
            JSON.stringify(grant.capabilities) === JSON.stringify(review));
          expect(current).toBeTruthy();
          created.set(width, current);
        }},
        { state: 'revoke-grant', role: 'operator', path, mockup: mock('revoke-grant'), ...capture, before(_page, { width }) {
          const saved = created.get(width);
          expect(saved).toBeTruthy();
          sql(`DELETE FROM authority_grants WHERE id='${saved.id}';`);
        }, async check(page) {
          await grants(page).getByRole('link', { name: 'Revoke Taylor Reed’s authority grant' }).click();
          const form = page.getByRole('region', { name: 'Revoke authority grant' });
          await expect(form.getByRole('heading', { name: 'Revoke Taylor Reed’s grant?' })).toBeVisible();
          await expect(form).toContainText('Operations · Read and review proposals');
          await expect(grants(page).getByRole('link', { name: /^Revoke/ })).toHaveCount(0);
          const reason = form.getByLabel('Reason for revocation');
          await reason.fill('End the temporary Operations review assignment.');
          await reason.blur();
        }, async after(page) {
          const written = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname.endsWith(taylor + '/revoke'));
          await page.getByRole('button', { name: 'Revoke grant', exact: true }).click();
          const response = await written;
          expect(response.status()).toBe(200);
          expect(response.request().postDataJSON().expectedRevision).toBe(1);
          await expect(page.getByRole('status')).toContainText('Authority change recorded');
          await expect(grants(page).getByRole('listitem').filter({ hasText: 'Taylor Reed' })).toContainText('Revoked');
        }},
        { state: 'filtered', role: 'operator', path: path + '?participantId=employee-author', async check(page) {
          await expect(page.getByRole('button', { name: 'Participant: Morgan Lee' })).toBeVisible();
          await expect(grants(page).getByText('Taylor Reed', { exact: true })).toHaveCount(0);
          await page.getByRole('link', { name: 'Clear filter' }).click();
          await expect(grants(page).getByText('Taylor Reed', { exact: true })).toBeVisible();
        }},
        { state: 'employee-forbidden', role: 'employee', path, status: 404, async check(page) {
          await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
        }},
        { state: 'paged-filter', role: 'operator', width: 390, path, before() {
          sql(`INSERT INTO authority_grants(id,workspace_id,participant_id,team_id,capabilities,issued_by,reason)
            SELECT 'zzz_visual_authority_'||n,workspace_id,'platfolio-observer','team_operations',ARRAY['knowledge:read'],
              'governance-operator','Page boundary proof.'
            FROM memberships CROSS JOIN generate_series(1,31) n WHERE id='mem_fixture_employee';`);
        }, async check(page) {
          await grants(page).getByRole('link', { name: 'Next page' }).click();
          await expect(page).toHaveURL(/cursor=/);
          const filter = page.getByRole('search', { name: 'Filter authority grants' });
          await filter.getByRole('button', { name: 'Participant: All participants' }).click();
          await filter.getByRole('searchbox', { name: 'Search participant options' }).fill('Morgan');
          await filter.getByRole('button', { name: 'Morgan Lee', exact: true }).click();
          await expect(page).toHaveURL(path + '?participantId=employee-author');
          await expect(grants(page).getByRole('listitem')).toHaveCount(1);
        }},
      ],
    });
  } finally {
    await browser.close();
  }
});
