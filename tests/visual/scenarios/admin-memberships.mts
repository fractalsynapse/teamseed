import { expect } from '@playwright/test';
import { sql } from '../db.mts';
import { showThreeUnread } from '../notice-count-fixture.mts';
import { withProfileNames } from '../profile-names.ts';
import { withReferenceTime } from '../reference-time.mts';
import { paintWorkspaceAtReferenceWidths, verify } from './screen.mts';

const path = '/work/admin/memberships';
const holdings = path + '?view=memberships';
const invites = path + '?view=invitations';
const fresh = invites + '&new=1';
const refs = 'docs/mockups/work/admin/memberships';
const mock = (desktop, mobile = desktop + '-mobile') => ({ 1440: `${refs}/${desktop}.png`, 390: `${refs}/${mobile}.png` });
const records = page => page.getByRole('region', { name: 'Membership records' });
const managed = page => page.getByRole('region', { name: 'Investor invitations' });
const maya = 'maya@example.com';
const expiresAt = '2026-12-11T22:00:00.000Z';
const hiddenWorkspace = 'visual_admin_memberships_other_workspace';
const issued = new Map();
const capture = { viewportCapture: true, prepareImage: paintWorkspaceAtReferenceWidths };
const revokeLink = (page, width) => managed(page).getByRole('link', { name: 'Review revocation' })
  .and(page.locator(`a[href$="revoke=${issued.get(width).id}"]`));

function stageMemberships() {
  sql(`BEGIN;
    CREATE TEMP TABLE visual_admin_membership_sources ON COMMIT DROP AS
      SELECT * FROM memberships WHERE id LIKE 'mem_fixture_%';
    INSERT INTO workspaces (id, name) VALUES ('${hiddenWorkspace}', 'Hidden visual fixture');
    SELECT initialize_legacy_chambers('${hiddenWorkspace}');
    UPDATE memberships SET workspace_id='${hiddenWorkspace}'
      WHERE workspace_id=(SELECT workspace_id FROM visual_admin_membership_sources WHERE class='employee');
    UPDATE membership_organizations SET name='Juniper Circuit Fund' WHERE id='org_fixture_investor';
    INSERT INTO memberships(id,workspace_id,participant_id,class,organization_id,state,source,effective_at,pending_since)
      SELECT 'mem_visual_admin_'||records.seq,base.workspace_id,base.participant_id,base.class,
        CASE WHEN base.class='customer' THEN 'org_fixture_supplier' ELSE base.organization_id END,
        'active',base.source,records.since::timestamptz,NULL
      FROM visual_admin_membership_sources base JOIN (VALUES
        ('supplier',2,'2026-10-14T12:00:00Z'),('customer',3,'2026-09-08T12:00:00Z'),
        ('investor',4,'2026-11-12T12:00:00Z'),('employee',5,'2024-03-04T12:00:00Z')) records(class,seq,since)
      ON records.class=base.class;
    INSERT INTO memberships(id,workspace_id,participant_id,class,state,source,pending_since)
      SELECT 'mem_visual_admin_1',workspace_id,'visual-memberships-maya','investor','pending','investor_admission','2026-11-30T12:00:00Z'
      FROM visual_admin_membership_sources WHERE class='employee';
    INSERT INTO platfolio_membership_activity (membership_id,sync_state,checked_at,as_of,snapshot)
      SELECT CASE WHEN membership_id='mem_fixture_supplier' THEN 'mem_visual_admin_2' ELSE 'mem_visual_admin_3' END,
        'current',checked_at,as_of,snapshot
      FROM platfolio_membership_activity WHERE membership_id IN ('mem_fixture_supplier','mem_fixture_customer');
    UPDATE platfolio_membership_activity SET snapshot=jsonb_set(snapshot,'{level,label}',to_jsonb(
      CASE WHEN membership_id='mem_visual_admin_2' THEN 'Level 2'::text ELSE 'Level 1'::text END))
      WHERE membership_id IN ('mem_visual_admin_2','mem_visual_admin_3');
    COMMIT;`);
  showThreeUnread('governance-operator', 'doc_cooperative_voting_policy', 'ver_cooperative_voting_policy_1');
}

function resetInvitations() {
  sql(`BEGIN;
    UPDATE membership_invitations SET workspace_id='${hiddenWorkspace}'
      WHERE workspace_id=(SELECT workspace_id FROM memberships WHERE id='mem_visual_admin_5');
    DELETE FROM membership_invitations WHERE id IN ('visual_invitation_1','visual_invitation_2');
    INSERT INTO membership_invitations(id,workspace_id,email,class,organization_id,issued_by,expires_at,state,recipient_display_name,accepted_membership_id)
      SELECT fixture.id,m.workspace_id,fixture.email,'investor',fixture.organization_id,'governance-operator',
        '${expiresAt}',fixture.state,fixture.name,fixture.holding
      FROM memberships m CROSS JOIN (VALUES
        ('visual_invitation_1','${maya}',NULL,'pending','Maya Ortiz',NULL),
        ('visual_invitation_2','juniper@example.com','org_fixture_investor','accepted','Juniper Circuit Fund','mem_visual_admin_4'))
        fixture(id,email,organization_id,state,name,holding)
      WHERE m.id='mem_visual_admin_5';
    COMMIT;`);
}

async function fillInvitation(page) {
  const form = page.getByRole('region', { name: 'New investor invitation' });
  await form.getByLabel('Recipient email').fill(maya);
  const name = form.getByLabel('Recipient name (optional)');
  await name.fill('Maya Ortiz');
  await name.blur();
}

async function checkDirectory(page) {
  await expect(page.getByRole('heading', { name: 'Memberships', level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Administration', exact: false }).last()).toBeVisible();
  await expect(records(page).getByRole('listitem')).toHaveCount(5);
  await expect(records(page).getByText('Individual · Employee · Fractal Synapse', { exact: true })).toBeVisible();
  const supplier = records(page).getByRole('listitem').filter({ hasText: 'Organization · Supplier' });
  await expect(supplier.getByRole('link', { name: 'Northline Systems' })).toBeVisible();
  await expect(supplier).toContainText('Member since');
  const investor = records(page).getByRole('listitem').filter({ hasText: 'Juniper Circuit Fund' });
  await expect(investor).toContainText('Nov 12, 2026');
  const applicant = records(page).getByRole('listitem').filter({ hasText: 'Maya Ortiz' });
  await expect(applicant).toContainText('Pending since');
  await expect(applicant).toContainText('Nov 30, 2026');
  await expect(managed(page).getByRole('link', { name: 'Manage invitations' })).toHaveAttribute('href', invites);
  await expect(managed(page).getByRole('link', { name: 'Create investor invitation' })).toHaveAttribute('href', fresh);
}

stageMemberships();
await withProfileNames({ 'governance-operator': 'Jordan Rivera', 'employee-author': 'Avery Chen', 'visual-memberships-maya': 'Maya Ortiz' },
  () => withReferenceTime('2026-12-04T22:00:00.000Z', () => verify({
    slug: 'admin-memberships', variant: 'catalog', desktopChromium: true, partialRaster: false, desktop: [1440, 960], mobileHeight: 1550,
    cases: [
      { state: 'default', role: 'operator', path: holdings, mockup: mock('index', 'mobile'), ...capture, check: checkDirectory, async after(page) {
        await page.getByLabel('Membership class').selectOption('investor');
        await expect(records(page).getByRole('listitem')).toHaveCount(2);
        await page.getByLabel('Status').selectOption('pending');
        await expect(records(page).getByRole('listitem')).toHaveCount(1);
        await expect(records(page).getByRole('link', { name: 'Maya Ortiz' })).toHaveAttribute('href', path + '/mem_visual_admin_1');
      }},
      { state: 'investor-invitations-entry', role: 'operator', path: holdings, mockup: mock('investor-invitations-entry'),
        ...capture, check: checkDirectory },
      { state: 'managed-investor-invitations', role: 'operator', path: invites, mockup: mock('managed-investor-invitations'),
        ...capture, before: resetInvitations, async check(page) {
          await expect(managed(page).getByRole('listitem')).toHaveCount(2);
          await expect(managed(page).getByRole('link', { name: 'Create investor invitation' })).toHaveAttribute('href', fresh);
          await expect(managed(page).getByRole('link', { name: 'Back to membership records' })).toHaveAttribute('href', path);
          await expect(managed(page).getByText('Juniper Circuit Fund')).toBeVisible();
        }, async after(page) {
          await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
          await managed(page).getByRole('button', { name: 'Copy link' }).click();
          await expect(managed(page).getByText('Invitation link copied.')).toBeVisible();
          expect(await page.evaluate(() => navigator.clipboard.readText()))
            .toBe(new URL('/work/account/invitations/visual_invitation_1', page.url()).href);
        },
      },
      { state: 'new-investor-invitation', role: 'operator', path: fresh, mockup: mock('new-investor-invitation'),
        ...capture, async check(page) {
          await fillInvitation(page);
          await expect(page.getByRole('button', { name: 'Create investor invitation' })).toBeEnabled();
        }, async after(page) {
          const picker = page.getByRole('button', { name: /Organization \(optional\)/ });
          await picker.click();
          await page.getByRole('searchbox', { name: /Search organization/ }).fill('Northline');
          await page.getByRole('button', { name: 'Northline Systems', exact: true }).click();
          await expect(picker).toHaveAccessibleName('Organization (optional): Northline Systems');
          const options = await page.request.get('/api/v1/admin/invitations/organization-options?organizationId=org_fixture_supplier');
          expect(await options.json()).toEqual({ items: [{ id: 'org_fixture_supplier', name: 'Northline Systems' }], nextCursor: null });
          const hidden = await page.request.get('/api/v1/admin/invitations/organization-options?organizationId=org_unavailable');
          expect(await hidden.json()).toEqual({ items: [], nextCursor: null });
        },
      },
      { state: 'investor-invitation-created', role: 'operator', path: fresh, mockup: mock('investor-invitation-created'),
        ...capture, before() {
          sql("DELETE FROM membership_invitations WHERE id='visual_invitation_1';");
        }, async check(page, { width }) {
          await fillInvitation(page);
          const response = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/v1/admin/invitations');
          await page.getByRole('button', { name: 'Create investor invitation' }).click();
          const result = await response;
          expect(result.status()).toBe(201);
          const invitation = await result.json();
          expect(invitation).toMatchObject({ recipientDisplayName: 'Maya Ortiz', state: 'pending', expiresAt });
          issued.set(width, invitation);
          await expect(page.getByRole('status').filter({ hasText: 'Investor invitation created' })).toBeVisible();
          await expect(page.getByText(maya, { exact: true })).toBeVisible();
          await expect(page.getByRole('link', { name: 'Invitation link' })).toHaveAttribute('href', new URL(invitation.path, page.url()).href);
        }, async after(page, { width }) {
          await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
          await page.getByRole('button', { name: 'Copy invitation link' }).click();
          await expect(page.getByText('Invitation link copied.')).toBeVisible();
          expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(new URL(issued.get(width).path, page.url()).href);
        },
      },
      { state: 'revoke-investor-invitation', role: 'operator', path: invites, mockup: mock('revoke-investor-invitation'),
        ...capture, async check(page, { width }) {
          await revokeLink(page, width).click();
          const review = page.getByRole('region', { name: 'Review invitation revocation' });
          await expect(review.getByRole('heading', { name: 'Revoke Maya Ortiz’s invitation?' })).toBeVisible();
          await expect(review.getByRole('button', { name: 'Revoke invitation', exact: true })).toBeEnabled();
          await expect(review.getByRole('link', { name: 'Keep invitation' })).toHaveAttribute('href', invites);
        },
      },
      { state: 'investor-invitation-revoked', role: 'operator', path: invites, mockup: mock('investor-invitation-revoked'),
        ...capture, async check(page, { width }) {
          await revokeLink(page, width).click();
          await page.getByRole('button', { name: 'Revoke invitation', exact: true }).click();
          await expect(page.getByRole('status').filter({ hasText: 'Investor invitation revoked' })).toBeVisible();
          await expect(revokeLink(page, width)).toHaveCount(0);
          await expect(managed(page).getByRole('listitem').filter({ hasText: 'Maya Ortiz' })).toContainText('Revoked');
        },
      },
      { state: 'unauthorized', role: 'employee', path: invites, status: 404, async check(page) {
        await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
        expect((await page.request.get('/api/v1/admin/invitations/organization-options')).status()).toBe(403);
      }},
    ],
  })));
