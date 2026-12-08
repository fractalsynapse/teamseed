import { expect } from '@playwright/test';
import { membershipDate } from '../../../packages/ui/src/work/membership-labels.ts';
import { verify } from './screen.mjs';
import { invitationDates, prepare, withInvitationTime } from './invitation-fixture.mjs';

const slug = 'invitations';
const path = '/work/account/invitations';
const folder = 'docs/mockups/work/account/invitations';
const mockup = (desktop, mobile) => ({ 1440: `${folder}/${desktop}.png`, 390: `${folder}/${mobile}.png` });
const rows = [
  { state: 'pending', status: 'Ready to accept', label: 'Individual · Expires ' },
  { state: 'accepted', status: 'Accepted', label: 'Organization · Expiry ' },
  { state: 'expired', status: 'Expired', label: 'Individual · Expiry ' },
];
const region = (page) => page.getByRole('region', { name: 'Your invitations' });

async function list(page) {
  const response = await page.request.get('/api/v1/account/invitations');
  expect(response.status()).toBe(200);
  return (await response.json()).items;
}

async function shell(page) {
  await expect(page.getByRole('heading', { name: 'Invitations', level: 1 })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Account' }).getByRole('link', { name: 'Membership' })).toHaveAttribute('aria-current', 'page');
}

async function empty(page) {
  await shell(page);
  expect(await list(page)).toEqual([]);
  await expect(region(page)).toContainText('You have no invitations.');
}

await verify({ slug, variant: 'empty', cases: [
  { state: 'empty', role: 'applicant', path, mockup: mockup('empty', 'empty-mobile'), check: empty,
    async after(page, { width }) {
      if (width === 390) {
        const menu = page.getByRole('button', { name: 'Menu', exact: true });
        const home = page.getByRole('navigation', { name: 'Workspace', exact: true }).getByRole('link', { name: 'Home', exact: true });
        await expect(home).toBeHidden();
        await menu.click();
        await expect(home).toBeVisible();
        await menu.click();
        await expect(home).toBeHidden();
      }
      await page.getByRole('link', { name: '← Membership', exact: true }).click();
      await expect(page).toHaveURL(/\/work\/account\/membership$/);
    } },
] });

prepare();
await withInvitationTime(() => verify({ slug, variant: 'pinned-expiry-dates', cases: [
  { state: 'populated', role: 'applicant', path, mockup: mockup('index', 'mobile'), async check(page) {
    await shell(page);
    const records = await list(page);
    const visibleRows = region(page).getByRole('listitem');
    expect(records).toHaveLength(3);
    await expect(visibleRows).toHaveCount(3);
    for (const [index, row] of rows.entries()) {
      const expiresAt = invitationDates[index];
      expect(records[index]).toMatchObject({ class: 'investor', state: row.state, expiresAt, path: `${path}/inv_parity_${index + 1}` });
      const item = visibleRows.nth(index);
      await expect(item.getByText(row.status, { exact: true })).toBeVisible();
      await expect(item.getByText(row.label + membershipDate(expiresAt), { exact: true })).toBeVisible();
      await expect(item.getByRole('link')).toHaveAttribute('href', records[index].path);
    }
    await expect(region(page).getByText('Harbor Systems · Investor invitation')).toBeVisible();
    await expect(page.getByRole('banner').getByRole('link', { name: 'Export', exact: true })).toHaveCount(0);
  }, async after(page) {
    await region(page).getByRole('listitem').first().getByRole('link').click();
    await expect(page).toHaveURL(/\/work\/account\/invitations\/inv_parity_1$/);
    await expect(page.getByRole('heading', { name: 'Review invitation', level: 1 })).toBeVisible();
  } },
  { state: 'other-signed-in-account', role: 'investor', path, check: empty, async after(page) {
    const response = await page.request.get('/api/v1/account/invitations/inv_parity_1');
    expect(response.status()).toBe(404);
  } },
] }));
