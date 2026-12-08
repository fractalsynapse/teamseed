import { expect } from '@playwright/test';
import { membershipDeadline } from '../../../packages/ui/src/work/membership-labels.ts';
import { sql } from '../db.mjs';
import { withProfileNames } from '../profile-names.ts';
import { invitationDates, withInvitationTime } from './invitation-fixture.mjs';
import { verify } from './screen.mjs';

const url = '/work/account/invitations';
const folder = 'docs/mockups/work/account/invitations/inv_maya_investor';
const name = 'Maya Ortiz';
const deadline = '2026-12-11T22:00:00.000Z';
const mockup = (state) => ({ 1440: `${folder}/${state}.png`, 390: `${folder}/${state}-mobile.png` });
const path = (index) => `${url}/inv_parity_${index}`;
const screen = (state, index) => ({ state, role: 'applicant', path: path(index), mockup: mockup(state), viewportCapture: true });

async function verifyAccount(page) {
  await expect(page.getByRole('link', { name: `Account for ${name}`, exact: true })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Account', exact: true }).getByRole('link', { name: 'Membership' }))
    .toHaveAttribute('aria-current', 'page');
}

async function getInvitation(page, index, status = 200) {
  const response = await page.request.get(`/api/v1/account/invitations/inv_parity_${index}`);
  expect(response.status()).toBe(status);
  return response.json();
}

sql(`UPDATE membership_invitations SET expires_at='${deadline}' WHERE id='inv_parity_1';`);
try {
  await withInvitationTime(() => withProfileNames({ 'investor-applicant': name }, () => verify({ slug: 'invitation', variant: 'verified-recipient',
    desktopChromium: true, desktop: [1440, 868], mobileHeight: 780, cases: [
      { ...screen('expired-investor-invitation', 3), async check(page) {
        await verifyAccount(page);
        expect(await getInvitation(page, 3)).toMatchObject({ state: 'expired', class: 'investor' });
        await expect(page.getByRole('heading', { name: 'Invitation expired', level: 1 })).toBeVisible();
        await expect(page.getByRole('link', { name: 'Back to Account' })).toHaveAttribute('href', '/work/account');
        await expect(page.getByRole('button', { name: 'Accept invitation' })).toHaveCount(0);
      }, async after(page) {
        await page.getByRole('link', { name: 'Back to Account' }).click();
        await expect(page).toHaveURL(/\/work\/account$/);
      } },
      { ...screen('verified-investor-invitation', 1), async check(page) {
        await verifyAccount(page);
        expect(await getInvitation(page, 1)).toMatchObject({ state: 'pending', class: 'investor', expiresAt: deadline });
        await expect(page.getByRole('heading', { name: 'Review invitation', level: 1 })).toBeVisible();
        await expect(page.getByText(`${name} · Verified account`, { exact: true })).toBeVisible();
        await expect(page.getByText('Investor · Individual', { exact: true })).toBeVisible();
        await expect(page.getByText('Ready to accept', { exact: true })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Accept invitation' })).toBeEnabled();
        await expect(page.locator('time')).toHaveAttribute('datetime', deadline);
        await expect(page.locator('time')).toHaveText(membershipDeadline(deadline));
      } },
      { state: 'accepted-organizational', role: 'applicant', path: path(2), async check(page) {
        await verifyAccount(page);
        expect(await getInvitation(page, 2)).toMatchObject({ state: 'accepted', organizationName: 'Harbor Systems' });
        await expect(page.getByText('Investor · Harbor Systems', { exact: true })).toBeVisible();
        await expect(page.getByText('You accepted this invitation.', { exact: false })).toBeVisible();
        await expect(page.getByRole('link', { name: 'View membership' })).toHaveAttribute('href', '/work/account/membership');
        await expect(page.getByRole('button', { name: 'Accept invitation' })).toHaveCount(0);
      } },
      { state: 'wrong-account', role: 'investor', path: path(1), status: 404, async check(page) {
        await getInvitation(page, 1, 404);
        await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
        await expect(page.getByText(`${name} · Verified account`)).toHaveCount(0);
      } },
    ] })));
} finally {
  sql(`UPDATE membership_invitations SET expires_at='${invitationDates[0]}' WHERE id='inv_parity_1';`);
}
