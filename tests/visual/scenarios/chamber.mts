import { expect } from '@playwright/test';
import { paintWorkspaceAtReferenceWidths, verify } from './screen.mts';
import { withProfileNames } from '../profile-names.ts';
import { chamberProfiles, selectChamberActivity, stageChamberDetail } from './chamber-detail-fixture.mts';

const path = '/work/governance/chambers';
const chamberPath = chamber => `${path}/chamber_${chamber}`;
const apiPath = chamber => `/api/v1/chambers/chamber_${chamber}`;
const membership = page => page.getByRole('region', { name: 'Your membership' });
const roster = page => page.getByRole('region', { name: 'Member organizations' });
const open = page => page.getByRole('region', { name: 'Open for participation' });
const decisions = page => page.getByRole('region', { name: 'Recent decisions' });
const cases = await stageChamberDetail();
const visualCases = Object.entries(cases).map(([state, example]) => {
  const supplier = state === 'supplier';
  const prefix = `docs/mockups/work/governance/chambers/chamber_${state}`;
  const activityLabel = supplier ? 'Review ballot' : 'Review proposal';
  return {
    state, role: example.role, path: chamberPath(state), viewportCapture: true, prepareImage: paintWorkspaceAtReferenceWidths,
    mockup: { 1440: prefix + '/index.png', 390: prefix + '/mobile.png' },
    before() { selectChamberActivity(state); },
    async check(page) {
      const title = state[0].toUpperCase() + state.slice(1) + ' chamber';
      await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible();
      await expect(page.getByRole('link', { name: /All chambers/ })).toHaveAttribute('href', path);
      await expect(membership(page).getByText('Active', { exact: true })).toBeVisible();
      await expect(membership(page).getByText(example.capacity, { exact: true })).toBeVisible();
      await expect(membership(page).getByRole('link', { name: 'View membership' })).toHaveAttribute('href', '/work/account/membership');
      await expect(open(page).getByRole('heading', { level: 3 })).toHaveText(example.openTitle);
      await expect(open(page).getByRole('link', { name: activityLabel })).toHaveAttribute('href', example.openPath);
      await expect(decisions(page).getByRole('heading', { level: 3 })).toHaveText(example.decisionTitle);
      await expect(decisions(page).getByRole('link', { name: 'Read decision' })).toHaveAttribute('href', example.decisionPath);
      const response = await page.request.get(apiPath(state));
      expect(response.status()).toBe(200);
      const data = await response.json();
      expect(data.visibleActivity.map(({ title, candidateNumber }) => `${title} · v${candidateNumber}`)).toEqual([
        example.openTitle, example.decisionTitle,
      ]);
      expect(data.visibleActivity.find(item => item.path === example.decisionPath).chamberName).toBeUndefined();
      if (supplier) {
        await expect(open(page).getByText('Ballot · Supplier chamber at ballot opening')).toBeVisible();
        expect(data.visibleActivity.find(item => item.path === example.openPath).chamberName).toBe('Supplier chamber');
        await expect(roster(page).getByRole('listitem')).toHaveText(['Harbor Relay', 'Northline Systems']);
        expect(data.roster.length).toBe(2);
      } else {
        await expect(roster(page)).toHaveCount(0);
        expect(data.roster).toBeUndefined();
      }
    },
    async after(page, { width }) {
      if (supplier) {
        const menu = page.getByText('Menu', { exact: true });
        if (width === 390) await menu.click();
        await expect(page.getByRole('link', { name: 'Administration', exact: true })).toHaveAttribute('href', '/work/admin');
        if (width === 390) await menu.click();
      }
      await open(page).getByRole('link', { name: activityLabel }).click();
      await expect(page).toHaveURL(example.openPath);
      await page.goBack();
      await decisions(page).getByRole('link', { name: 'Read decision' }).click();
      await expect(page).toHaveURL(example.decisionPath);
      await expect(page.getByRole('region', { name: 'Decision record' })).toBeVisible();
    },
  };
});

await withProfileNames(chamberProfiles, () => verify({
  slug: 'chamber', variant: 'catalog', desktopChromium: true, partialRaster: false, desktop: [1440, 850], mobileHeight: 1300,
  cases: [
    ...visualCases,
    { state: 'member-roster-hidden', role: 'supplier', path: chamberPath('supplier'), async check(page) {
      await expect(membership(page)).toContainText('Representing Northline Systems');
      await expect(roster(page)).toHaveCount(0);
      await expect(open(page).getByRole('link', { name: 'Review ballot' })).toBeVisible();
      const data = await (await page.request.get(apiPath('supplier'))).json();
      expect(data.roster).toBeUndefined();
    }},
    { state: 'other-capacity', role: 'employee', path: chamberPath('supplier'), async check(page) {
      await expect(membership(page)).toContainText('No membership in this chamber.');
      await expect(roster(page)).toHaveCount(0);
      await expect(open(page).getByRole('link', { name: 'Review ballot' })).toBeVisible();
    }},
    { state: 'unauthorized', role: 'applicant', path: chamberPath('supplier'), status: 404, async check(page) {
      await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
      expect((await page.request.get(apiPath('supplier'))).status()).toBe(403);
    }},
  ],
}));
