import { readFile } from 'node:fs/promises';
import { expect } from '@playwright/test';
import { completeNeutralSignIn, enterNeutralProvider, provisionNeutralOperator, provisionNeutralParticipant } from '../../acceptance/neutral-fixture.ts';
import { readCatalog } from '../catalog.mts';
import { sql } from '../db.mts';
import { withReferenceTime } from '../reference-time.mts';
import { evaluatePage, writeReport } from '../report.mts';
import { visualEnvironment } from '../session.mts';
import { verify, verifyCopiedCitation } from './screen.mts';

const { origin } = visualEnvironment();
if (process.env.TEAMSEED_AUDIT_FIXTURE === 'fractalsynapse' || process.env.TEAMSEED_ORGANIZATION_NAME !== 'Riverbend Cooperative') {
  throw new Error('Use the neutral visual single-stack audit for managed membership administration.');
}

const operator = await provisionNeutralOperator();
const applicant = await provisionNeutralParticipant({ firstName: 'Lane', lastName: 'Clarke' });
const slug = 'admin-memberships';
const base = '/work/admin/memberships';
const invitations = `${base}?view=invitations`;
const form = `${invitations}&new=1`;
const receipt = (id) => `${invitations}&invitation=${id}`;
const api = '/api/v1/admin/invitations';
const chamber = 'delivery-partners';
const organization = 'Northline Logistics';
const proof = 'Operations director confirmation · Dec 7, 2026';
const sent = 'inv_delivery_northline';
const retry = 'inv_delivery_retry';
const expiresAt = '2026-12-15T20:00:00.000Z';
const folder = 'docs/split-mockups/phase-2/work/admin/memberships';
const mockup = (file) => ({ 1440: `${folder}/${file}.png`, 390: `${folder}/${file}-mobile.png` });
const region = (page) => page.getByRole('region', { name: 'Invitation details' });

sql(`BEGIN;
  INSERT INTO workspace_participants (id, workspace_id, display_name)
    SELECT 'maya-admin-visual', workspace_id, 'Maya Ortiz' FROM installation_workspace;
  INSERT INTO workspace_chambers (workspace_id, id, class, name, source, admission_mode, updated_at)
    SELECT workspace_id, 'chamber_' || seed.class, seed.class, seed.name, 'teamseed_invitation', seed.mode, '2026-12-07T15:00:00Z'
    FROM installation_workspace CROSS JOIN (VALUES
      ('community', 'Community members', 'administrator_review'),
      ('${chamber}', 'Delivery partners', 'recorded_governance_decision'),
      ('food', 'Food producers', 'administrator_review')
    ) AS seed(class, name, mode);
  INSERT INTO chamber_revisions (workspace_id, class, revision, name, state, admission_mode, recorded_at)
    SELECT workspace_id, class, revision, name, state, admission_mode, updated_at FROM workspace_chambers;
  INSERT INTO membership_organizations (id, workspace_id, name)
    SELECT 'org_delivery_northline', workspace_id, '${organization}' FROM installation_workspace;
  INSERT INTO memberships (id, workspace_id, participant_id, class, organization_id, state, source, admission_mode, pending_since, effective_at)
    SELECT fixture.id, workspace_id, 'maya-admin-visual', '${chamber}', fixture.organization_id, fixture.state,
      'teamseed_invitation', 'recorded_governance_decision', fixture.pending::timestamptz, fixture.effective::timestamptz
    FROM installation_workspace CROSS JOIN (VALUES
      ('mem_delivery_northline', 'org_delivery_northline', 'pending', '2026-12-08T15:00:00Z', NULL),
      ('mem_delivery_maya', NULL, 'active', NULL, '2026-12-07T15:00:00Z')
    ) AS fixture(id, organization_id, state, pending, effective);
  INSERT INTO membership_invitations (id, workspace_id, email, class, organization_id, issued_by, expires_at, state,
    chamber_name, affiliation_evidence, account_setup, recipient_display_name)
    SELECT fixture.id, workspace_id, fixture.email, '${chamber}', 'org_delivery_northline', '${operator.participantId}',
      '${expiresAt}', 'pending', 'Delivery partners', '${proof}', fixture.setup, 'Maya Ortiz'
    FROM installation_workspace CROSS JOIN (VALUES
      ('${sent}', 'maya-sent@example.invalid', 'sent'), ('${retry}', 'maya-retry@example.invalid', 'needs_review')
    ) AS fixture(id, email, setup);
  INSERT INTO invitation_account_deliveries (invitation_id, revision, status) VALUES ('${retry}', 1, 'needs_review');
  INSERT INTO membership_invitations (id, workspace_id, email, class, issued_by, expires_at, state)
    SELECT 'archived_visual_' || sequence, workspace_id, 'history-' || sequence || '@example.invalid',
      '${chamber}', '${operator.participantId}', '2026-12-01T20:00:00Z', 'expired'
    FROM installation_workspace CROSS JOIN generate_series(1, 31) AS sequence;
COMMIT;`);

async function invitation(page, id) {
  const result = await page.request.get(api, { params: { limit: '100' } });
  expect(result.status()).toBe(200);
  const { items } = await result.json();
  return items.find(item => item.id === id);
}

async function fill(page, organizational = false) {
  await page.getByLabel('Chamber', { exact: true }).selectOption(chamber);
  if (organizational) await page.getByRole('radio', { name: /^Organization/ }).check();
  await page.getByLabel('Recipient email').fill(organizational ? 'maya@example.invalid' : 'robin@example.invalid');
  await page.getByLabel('Recipient name (optional)').fill(organizational ? 'Maya Ortiz' : 'Robin Shah');
  await page.getByLabel('Recipient name (optional)').blur();
  if (organizational) {
    await page.getByLabel('Checked affiliation reference').fill(proof);
    await page.getByLabel('Checked affiliation reference').blur();
  }
}

async function searchOrganization(page) {
  await page.getByRole('button', { name: /^Organization:/ }).click();
  const search = page.getByRole('searchbox', { name: 'Search organization options' });
  await search.fill('Northline');
  const options = page.getByRole('list', { name: 'Organization options' });
  await expect(options.getByRole('button', { name: organization })).toBeVisible();
  return options;
}

async function issueInvitation(page) {
  const submitted = page.waitForResponse(item => new URL(item.url()).pathname === api && item.request().method() === 'POST');
  await page.getByRole('button', { name: 'Issue invitation' }).click();
  expect((await submitted).status()).toBe(201);
  await expect(page).toHaveURL(url => url.pathname === base && url.searchParams.has('invitation'));
  const id = new URL(page.url()).searchParams.get('invitation');
  await expect(page).toHaveURL(receipt(id));
  return invitation(page, id);
}

async function savedReceipt(page, id, setupLabel, setupState) {
  const saved = await invitation(page, id);
  expect(saved).toMatchObject({ id, recipientDisplayName: 'Maya Ortiz', organizationName: organization,
    class: chamber, expiresAt, accountSetup: setupState, path: `/work/account/invitations/${id}` });
  await expect(page.getByRole('heading', { name: 'Invitation for Maya Ortiz', level: 1 })).toBeVisible();
  await expect(region(page)).toContainText(setupLabel);
  await expect(region(page).locator('time')).toHaveAttribute('datetime', expiresAt);
  await expect(region(page).getByRole('link', { name: 'Back to membership records' })).toHaveAttribute('href', base);
  await expect(region(page).getByRole('link', { name: 'Revoke invitation' })).toHaveAttribute('href', `${invitations}&revoke=${id}`);
}

async function authenticate(page, destination, role) {
  await page.goto(destination);
  await enterNeutralProvider(page);
  await completeNeutralSignIn(page, role === 'verified applicant' ? applicant : operator);
  await expect(page).toHaveURL(destination);
}

const rows = await withReferenceTime('2026-12-08T20:00:00Z', () => verify({
  slug, variant: 'riverbend-managed-admin', desktopContext: true, mobileHeight: 854, authenticate,
  cases: [
    { state: 'managed-holdings', role: 'membership administrator', path: `${base}?class=${chamber}`, mockup: mockup('memberships'),
      async check(page) {
        const records = page.getByRole('region', { name: 'Membership records' });
        await expect(records.getByRole('listitem')).toHaveCount(2);
        await expect(records.getByRole('listitem').first().getByRole('link')).toHaveText('Maya Ortiz');
        await expect(records.getByRole('link', { name: organization })).toHaveAttribute('href', `${base}/mem_delivery_northline`);
        await expect(records.getByRole('link', { name: 'Maya Ortiz' })).toHaveAttribute('href', `${base}/mem_delivery_maya`);
      },
      async after(page) {
        await page.getByLabel(/Membership class|Chamber/).selectOption('food');
        await expect(page).toHaveURL(url => url.pathname === base && url.searchParams.get('class') === 'food');
        await expect(page.getByText('No membership records to show.')).toBeVisible();
        await page.getByRole('link', { name: 'New invitation' }).click();
        await expect(page).toHaveURL(form);
      },
    },
    { state: 'individual-recipient', role: 'membership administrator', path: form, mockup: mockup('invite-individual'),
      async check(page) { await fill(page); await expect(page.getByRole('button', { name: 'Issue invitation' })).toBeEnabled(); },
      async after(page) {
        expect(await issueInvitation(page)).toMatchObject({ class: chamber, recipientDisplayName: 'Robin Shah', organizationName: null, expiresAt });
      },
    },
    { state: 'organization-recipient', role: 'membership administrator', path: form, mockup: mockup('invite-organization'),
      async check(page) {
        await fill(page, true);
        await (await searchOrganization(page)).getByRole('button', { name: organization }).click();
        await page.getByLabel('Checked affiliation reference').focus();
        await page.getByLabel('Checked affiliation reference').blur();
        await expect(page.locator('input[name="organizationId"]')).toHaveValue('org_delivery_northline');
      },
      async after(page) {
        expect(await issueInvitation(page)).toMatchObject({ class: chamber, recipientDisplayName: 'Maya Ortiz', organizationName: organization, expiresAt });
      },
    },
    { state: 'new-organization', role: 'membership administrator', path: form, mockup: mockup('register-organization'),
      async check(page) {
        await fill(page, true);
        await searchOrganization(page);
        await page.getByRole('searchbox', { name: 'Search organization options' }).press('Escape');
        await page.getByRole('button', { name: 'Register an organization' }).click();
        await page.getByLabel('Organization name').fill(organization);
        await page.getByLabel('Organization name').blur();
        await expect(page.getByRole('button', { name: 'Issue invitation' })).toBeDisabled();
      },
      async after(page, { width }) {
        await page.getByLabel('Organization name').fill(`Riverbend Dispatch ${width}`);
        const registration = page.waitForResponse(item => new URL(item.url()).pathname === '/api/v1/admin/membership-organizations'
          && item.request().method() === 'POST');
        await page.getByRole('button', { name: 'Save organization' }).click();
        const saved = await registration;
        expect(saved.status()).toBe(201);
        const { id } = await saved.json();
        await expect(page.getByRole('button', { name: `Organization: Riverbend Dispatch ${width}` })).toBeVisible();
        await expect(page.locator('input[name="organizationId"]')).toHaveValue(id);
        await expect(page.getByRole('button', { name: 'Issue invitation' })).toBeEnabled();
        await expect(page.getByLabel('Checked affiliation reference')).toHaveValue(proof);
        await expect(page.getByLabel('Recipient email')).toHaveValue('maya@example.invalid');
      },
    },
    { state: 'setup-email-sent', role: 'membership administrator', path: receipt(sent), mockup: mockup('invite-sent'),
      async check(page) { await savedReceipt(page, sent, 'Verification email sent', 'sent'); },
      async after(page, { width }) {
        await page.reload();
        await verifyCopiedCitation(page, region(page), new URL(`/work/account/invitations/${sent}`, origin).href,
          { label: 'Copy invitation link', confirmation: 'Invitation link copied.' });
        if (width === 1440) {
          const visitor = await page.context().browser().newPage({ baseURL: origin });
          try {
            await authenticate(visitor, receipt(sent), 'membership administrator');
            await savedReceipt(visitor, sent, 'Verification email sent', 'sent');
          } finally {
            await visitor.context().close();
          }
        }
      },
    },
    { state: 'setup-needs-review', role: 'membership administrator', path: receipt(retry), mockup: mockup('invite-retry'),
      before() {
        sql(`UPDATE membership_invitations SET account_setup='needs_review', expires_at='${expiresAt}', revision=revision+1 WHERE id='${retry}';
          UPDATE invitation_account_deliveries SET status='needs_review', revision=revision+1 WHERE invitation_id='${retry}';`);
      },
      async check(page) { await savedReceipt(page, retry, 'Needs review', 'needs_review'); },
      async after(page) {
        // Keep the captured expiration pinned. The live delivery worker uses the database clock.
        const deliveryExpiration = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
        sql(`UPDATE membership_invitations SET expires_at='${deliveryExpiration}' WHERE id='${retry}';`);
        const response = page.waitForResponse(item => new URL(item.url()).pathname === `${api}/${retry}/account-setup` && item.request().method() === 'POST');
        await region(page).getByRole('button', { name: 'Retry account setup' }).click();
        const queued = await response;
        expect(queued.status()).toBe(200);
        await expect(page).toHaveURL(receipt(retry));
        await expect(region(page)).toContainText('Verification email sent', { timeout: 15_000 });
        expect(await invitation(page, retry)).toMatchObject({ id: retry, accountSetup: 'sent', expiresAt: deliveryExpiration });
      },
    },
    { state: 'unauthorized-saved-invitation', role: 'verified applicant', path: receipt(sent), status: 404,
      async check(page) {
        await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
        await expect(page.getByText('Maya Ortiz')).toHaveCount(0);
        expect((await page.request.get(api)).status()).toBe(403);
      },
    },
  ],
}));

const entry = (await readCatalog()).find(page => page.id === slug);
const screens = entry.screens.filter(({ file }) => file.startsWith(folder + '/'));
const exceptions = JSON.parse(await readFile('tests/visual/exceptions.json', 'utf8'));
const report = evaluatePage({ ...entry, screens }, rows, true, exceptions);
await writeReport([report]);
if (!report.closes) process.exitCode = 1;
