import { readFile } from 'node:fs/promises';
import { expect } from '@playwright/test';
import { completeNeutralSignIn, enterNeutralProvider, provisionNeutralParticipant } from '../../acceptance/neutral-fixture.ts';
import { readCatalog } from '../catalog.mts';
import { sql } from '../db.mts';
import { withReferenceTime } from '../reference-time.mts';
import { evaluatePage, writeReport } from '../report.mts';
import { visualEnvironment } from '../session.mts';
import { verify } from './screen.mts';

visualEnvironment();
if (process.env.TEAMSEED_AUDIT_FIXTURE === 'fractalsynapse' || process.env.TEAMSEED_ORGANIZATION_NAME !== 'Riverbend Cooperative') {
  throw new Error('Run managed invitation captures through the neutral visual single-stack audit.');
}

const applicant = await provisionNeutralParticipant({ firstName: 'Maya', lastName: 'Ortiz' });
const path = '/work/account/invitations';
const api = '/api/v1/account/invitations';
const folder = 'docs/split-mockups/phase-2/work/account/invitations';
const invite = 'inv_delivery_northline';
const accepted = 'inv_food_maya';
const expiresAt = '2026-12-15T20:00:00.000Z';
const reviewPath = path + '/' + invite;
const invitationApi = api + '/' + invite;

sql(`BEGIN;
  INSERT INTO workspace_chambers (workspace_id, id, class, name, source, admission_mode, updated_at)
    SELECT workspace_id, 'chamber_' || seed.key, seed.key, seed.name, 'teamseed_invitation', seed.mode, '2026-12-07T15:00:00Z'
    FROM installation_workspace CROSS JOIN (VALUES
      ('delivery-partners', 'Delivery partners', 'recorded_governance_decision'),
      ('food', 'Food producers', 'administrator_review')
    ) AS seed(key, name, mode);
  INSERT INTO chamber_revisions (workspace_id, class, revision, name, state, admission_mode, recorded_at)
    SELECT workspace_id, class, revision, name, state, admission_mode, updated_at FROM workspace_chambers;
  INSERT INTO membership_organizations (id, workspace_id, name)
    SELECT 'org_delivery_northline', workspace_id, 'Northline Logistics' FROM installation_workspace;
  INSERT INTO memberships (id, workspace_id, participant_id, class, state, source, admission_mode, pending_since)
    SELECT 'mem_food_maya', workspace_id, '${applicant.participantId}', 'food', 'pending', 'teamseed_invitation',
      'administrator_review', '2026-12-08T15:00:00Z' FROM installation_workspace;
  INSERT INTO membership_invitations (id, workspace_id, email, class, organization_id, issued_by, expires_at, state,
    accepted_membership_id, chamber_name, affiliation_evidence, account_setup, enrollment_subject)
    SELECT '${invite}', workspace_id, '${applicant.email}', 'delivery-partners', 'org_delivery_northline', 'audit', '${expiresAt}'::timestamptz,
      'pending', null, 'Delivery partners', 'Checked organization role for the isolated fixture.', 'existing_account', '${applicant.subject}'
    FROM installation_workspace
    UNION ALL
    SELECT '${accepted}', workspace_id, '${applicant.email}', 'food', null, 'audit', '${expiresAt}'::timestamptz, 'accepted', 'mem_food_maya',
      'Food producers', null, 'existing_account', '${applicant.subject}' FROM installation_workspace;
COMMIT;`);

async function authenticate(page, destination, participant = applicant) {
  await page.goto(destination);
  await enterNeutralProvider(page);
  await completeNeutralSignIn(page, participant);
  await expect(page).toHaveURL(destination);
}

const catalog = await readCatalog();
const exceptions = JSON.parse(await readFile('tests/visual/exceptions.json', 'utf8'));
const reports = [];
const referenceTime = '2026-12-10T14:20:00Z';
async function capture(options) {
  const rows = await withReferenceTime(referenceTime, () => verify({
    variant: 'riverbend-managed-recipient', desktopContext: true, mobileHeight: 854,
    authenticate: (page, destination) => authenticate(page, destination),
    ...options,
  }));
  const entry = catalog.find(({ id }) => id === options.slug);
  const screens = entry.screens.filter(({ file }) => file.startsWith(folder + '/'));
  expect(screens.length).toBeGreaterThan(0);
  reports.push(evaluatePage({ ...entry, screens }, rows, true, exceptions));
  await writeReport(reports);
}

await capture({
  slug: 'invitations',
  cases: [{ state: 'mixed-managed-invitations', role: 'verified recipient', path,
    mockup: { 1440: folder + '/recipient-invitations.png', 390: folder + '/recipient-invitations-mobile.png' },
    async check(page) {
      const result = await page.request.get(api);
      expect(result.status()).toBe(200);
      const { items } = await result.json();
      expect(items).toEqual([
        expect.objectContaining({ id: invite, organizationName: 'Northline Logistics', chamberName: 'Delivery partners', state: 'pending', expiresAt }),
        expect.objectContaining({ id: accepted, organizationName: null, chamberName: 'Food producers', state: 'accepted' }),
      ]);
      await expect(page.getByRole('link', { name: 'Account for Maya Ortiz' })).toBeVisible();
      await expect(page.getByRole('navigation', { name: 'Workspace tools' }).getByRole('link', { name: 'Search' })).toHaveCount(0);
      await expect(page.getByRole('navigation', { name: 'Workspace tools' }).getByRole('link', { name: 'Notices' })).toBeVisible();
      await expect(page.getByRole('link', { name: '← Membership' })).toHaveAttribute('href', '/work/account/membership');
      await expect(page.getByRole('link', { name: /Delivery partners/ })).toHaveAttribute('href', path + '/' + invite);
      await expect(page.getByRole('link', { name: /Food producers/ })).toHaveAttribute('href', path + '/' + accepted);
    },
    async after(page, { width }) {
      if (width === 390) {
        const menu = page.getByRole('button', { name: 'Menu' });
        expect((await menu.boundingBox()).height).toBeGreaterThanOrEqual(44);
        const home = page.getByRole('navigation', { name: 'Workspace', exact: true }).getByRole('link', { name: 'Home' });
        await expect(home).toBeHidden();
        await menu.click();
        await expect(home).toBeVisible();
        await menu.click();
        await expect(home).toBeHidden();
      }
      await page.getByRole('link', { name: /Delivery partners/ }).click();
      await expect(page).toHaveURL(path + '/' + invite);
      await expect(page.getByRole('heading', { name: 'Review invitation' })).toBeVisible();
    },
  }],
});

const other = await provisionNeutralParticipant({ firstName: 'Robin', lastName: 'Shah' });
const screen = (state, image, role = 'verified recipient') => ({
  state, role, path: reviewPath, mockup: {
    1440: `${folder}/${invite}/${image}.png`, 390: `${folder}/${invite}/${image}-mobile.png`,
  },
});
function resetInvitation(expires = expiresAt) {
  sql(`UPDATE membership_invitations SET expires_at='${expires}', state='pending', accepted_membership_id=NULL,
    revision=revision+1 WHERE id='${invite}';`);
}
async function inviteState(page, state) {
  const result = await page.request.get(invitationApi);
  expect(result.status()).toBe(200);
  expect(await result.json()).toMatchObject({ state, chamberName: 'Delivery partners', organizationName: 'Northline Logistics',
    admissionMode: 'recorded_governance_decision' });
}

await capture({
  slug: 'invitation',
  authenticate(page, destination, role) { return authenticate(page, destination, role === 'different verified account' ? other : applicant); },
  cases: [
    { ...screen('organization-invitation', 'invite-review'), before: () => resetInvitation(),
      async check(page) {
        await inviteState(page, 'pending');
        await expect(page.getByRole('heading', { name: 'Review invitation' })).toBeVisible();
        const holding = page.getByRole('region', { name: 'Organization membership' });
        await expect(holding).toContainText('Representative authority is reviewed separately.');
        await expect(holding.locator('time')).toHaveAttribute('datetime', expiresAt);
        await expect(holding.getByRole('button', { name: 'Accept invitation' })).toBeEnabled();
      },
      async after(page) {
        const request = page.waitForRequest(item => new URL(item.url()).pathname === invitationApi + '/accept' && item.method() === 'POST');
        await page.getByRole('button', { name: 'Accept invitation' }).click();
        const submitted = await request;
        await expect(page).toHaveURL('/work/account/membership?accepted=1');
        await expect(page.getByRole('region', { name: 'Pending managed membership' }).filter({ hasText: 'Northline Logistics' })).toBeVisible();
        const replay = await page.request.post(invitationApi + '/accept', {
          headers: { 'X-CSRF-Token': await submitted.headerValue('x-csrf-token'),
            'Idempotency-Key': await submitted.headerValue('idempotency-key') },
          data: submitted.postDataJSON(),
        });
        expect(replay.status()).toBe(200);
        expect(await replay.json()).toMatchObject({ organizationName: 'Northline Logistics', state: 'pending' });
      },
    },
    { ...screen('accepted-managed-invite', 'invite-accepted'),
      async check(page) {
        await inviteState(page, 'accepted');
        await expect(page.getByRole('heading', { name: 'Invitation accepted' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Accept invitation' })).toHaveCount(0);
      },
      async after(page) {
        await page.getByRole('link', { name: 'Open Membership' }).click();
        await expect(page).toHaveURL('/work/account/membership');
        await expect(page.getByText('Northline Logistics', { exact: true })).toBeVisible();
      },
    },
    { ...screen('expired-managed-invite', 'invite-expired'), before: () => resetInvitation('2026-12-09T20:00:00Z'),
      async check(page) {
        await inviteState(page, 'expired');
        await expect(page.getByRole('heading', { name: 'Invitation expired' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Accept invitation' })).toHaveCount(0);
      },
      async after(page) {
        await page.getByRole('region', { name: 'Next step' }).getByRole('link', { name: 'Back to invitations' }).click();
        await expect(page).toHaveURL(path);
      },
    },
    { ...screen('hidden-invite', 'invite-unavailable', 'different verified account'), status: 404, before: () => resetInvitation(),
      async check(page) {
        expect((await page.request.get(invitationApi)).status()).toBe(404);
        await expect(page.getByRole('heading', { name: 'Invitation unavailable' })).toBeVisible();
        await expect(page.getByRole('link', { name: 'Account for Robin Shah' })).toBeVisible();
        await expect(page.getByText('Northline Logistics', { exact: false })).toHaveCount(0);
        await expect(page.getByText('Delivery partners', { exact: false })).toHaveCount(0);
      },
      async after(page) {
        await page.getByRole('button', { name: 'Switch account' }).click();
        await expect(page.getByRole('heading', { name: 'Sign in to your account' })).toBeVisible();
        await completeNeutralSignIn(page, applicant);
        await expect(page).toHaveURL(reviewPath);
        await expect(page.getByRole('heading', { name: 'Review invitation' })).toBeVisible();
        await inviteState(page, 'pending');
      },
    },
  ],
});
if (reports.some(report => !report.closes)) process.exitCode = 1;
