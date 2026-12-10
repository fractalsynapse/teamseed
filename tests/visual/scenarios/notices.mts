import { expect } from '@playwright/test';
import { withProfileNames } from '../profile-names.ts';
import { resetNoticeRead, reviewer, supplier, withNoticeFixtures } from './notice-fixture.mts';
import { verify } from './screen.mts';

const path = '/work/account/notices';
const folder = 'docs/mockups/work/account/notices';
const profiles = {
  [supplier]: 'Avery Chen', [reviewer]: 'Jordan Rivera', 'employee-author': 'Avery Chen',
  'sponsored-drafter': 'Supplier docs assistant',
};
const mock = (desktop, mobile) => ({ 1440: `${folder}/${desktop}.png`, ...(mobile ? { 390: `${folder}/${mobile}.png` } : {}) });
const noticeList = (page) => page.getByRole('region', { name: 'Notice list' });

async function noticePage(page, view) {
  await expect(page.getByRole('heading', { name: 'Notices', exact: true, level: 1 })).toBeVisible();
  const workspaceTools = page.getByRole('navigation', { name: 'Workspace tools' });
  await expect(workspaceTools.getByRole('link', { name: /^Notices/ })).toHaveAttribute('href', path);
  await expect(page.getByRole('navigation', { name: 'Account', exact: true }).getByRole('link', { name: 'Notices', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('navigation', { name: 'Notices filters' }).getByRole('link', { name: view, exact: true })).toHaveAttribute('aria-current', 'page');
}

async function list(page) {
  const response = await page.request.get('/api/v1/account/notices?limit=15');
  expect(response.status()).toBe(200);
  return (await response.json()).items;
}

async function visibleRows(page, items) {
  const rows = noticeList(page).getByRole('listitem');
  await expect(rows).toHaveCount(items.length);
  for (const [index, item] of items.entries()) {
    const row = rows.nth(index);
    await expect(row.getByRole('link')).toHaveAttribute('href', item.path);
    await expect(row.locator('time')).toHaveAttribute('datetime', item.createdAt);
    await expect(row.getByRole('button', { name: `Mark read: ${item.title}`, exact: true })).toHaveCount(item.readAt ? 0 : 1);
  }
}

await withProfileNames(profiles, () => withNoticeFixtures(async ({ ballot, deliberation, handoff, publication }) => {
  await verify({ slug: 'notices', variant: 'pinned-delivery', desktopChromium: true, desktop: [1440, 868], mobileHeight: 921, cases: [
    { state: 'default', role: 'supplier', path, viewportCapture: true, mockup: mock('index', 'mobile'), async check(page) {
      await noticePage(page, 'All notices');
      await expect(page.getByRole('link', { name: 'Notice preferences', exact: true })).toHaveAttribute('href', '/work/account#notice-preferences');
      const items = await list(page);
      expect(items.map(({ topic, readAt, candidateNumber }) => [topic, Boolean(readAt), candidateNumber])).toEqual([
        ['ballot', false, 4], ['membership', false, undefined], ['proposal', false, 4], ['publication', true, undefined],
      ]);
      expect(items[0].path).toBe(ballot.path);
      await expect(noticeList(page).getByRole('link', { name: 'Vote on the Supplier onboarding revision · Candidate v4' }))
        .toHaveAttribute('href', ballot.path);
      expect(items[2].path).toContain(`/${deliberation.id}?`);
      expect(items.some(({ path: target }) => target === handoff.reviewPath)).toBe(false);
      expect((await page.request.get(publication.edition.editionPath)).status()).toBe(200);
      await visibleRows(page, items);
      await expect(page.getByRole('link', { name: 'Notices, 3 unread', exact: true })).toBeVisible();
    }, async after(page) {
      const [ballotNotice] = await list(page);
      const row = noticeList(page).getByRole('listitem').filter({ has: page.getByRole('link', { name: /^Vote on the Supplier onboarding revision/ }) });
      try {
        const response = page.waitForResponse((reply) => reply.request().method() === 'POST' && new URL(reply.url()).pathname.endsWith(`/${ballotNotice.id}/read`));
        await row.getByRole('button', { name: /^Mark read/ }).click();
        expect((await response).status()).toBe(200);
        await expect(row.getByRole('button', { name: /^Mark read/ })).toHaveCount(0);
        await expect(page.getByRole('link', { name: 'Notices, 2 unread', exact: true })).toBeVisible();
        expect((await list(page))[0].readAt).not.toBeNull();
      } finally {
        resetNoticeRead(ballotNotice.id);
      }
    } },
    { state: 'agent-proposal-review-notice', role: 'operator', path, viewportCapture: true,
      mockup: mock('agent-proposal-review-notice', 'agent-proposal-review-notice-mobile'), async check(page) {
        await noticePage(page, 'All notices');
        await expect(page.getByRole('link', { name: 'Notice preferences', exact: true })).toHaveAttribute('href', '/work/account#notice-preferences');
        const items = await list(page);
        expect(items.map(({ topic }) => topic)).toEqual(['proposal', 'publication']);
        expect(items[0]).toMatchObject({ candidateNumber: 4, path: handoff.reviewPath, agentDraft: {
          agentId: 'sponsored-drafter', agentLabel: 'Supplier docs assistant', sponsorId: 'employee-author', sponsorLabel: 'Avery Chen',
        } });
        await visibleRows(page, items);
        await expect(page.getByRole('link', { name: 'Review Supplier onboarding · Candidate v4' })).toHaveAttribute('href', handoff.reviewPath);
        await expect(page.getByText('Drafted by Supplier docs assistant · Sponsored by Avery Chen')).toBeVisible();
        await expect(page.getByRole('link', { name: 'Notices, 1 unread', exact: true })).toBeVisible();
      }, async after(page) {
        await page.getByRole('link', { name: 'Review Supplier onboarding · Candidate v4' }).click();
        await expect(page).toHaveURL(new URL(handoff.reviewPath, page.url()).href);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      } },
    { state: 'no-unread', role: 'employee', path: path + '?view=unread', viewportCapture: true, mockup: mock('no-unread'),
      async check(page) {
        await noticePage(page, 'Unread');
        await expect(page.getByRole('heading', { name: 'No unread notices' })).toBeVisible();
        await expect(page.getByRole('link', { name: 'View all notices' })).toHaveAttribute('href', path);
        await expect(page.getByRole('button', { name: /^Mark read/ })).toHaveCount(0);
        await expect(page.getByRole('link', { name: /^Notices, [0-9]+ unread$/ })).toHaveCount(0);
      }, async after(page) {
        await page.getByRole('link', { name: 'View all notices' }).click();
        await noticePage(page, 'All notices');
        const items = await list(page);
        expect(items).toHaveLength(1);
        expect(items[0]).toMatchObject({ topic: 'publication', readAt: expect.any(String) });
        await visibleRows(page, items);
      } },
  ] });
}));
