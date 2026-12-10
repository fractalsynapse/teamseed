import { chromium, expect } from '@playwright/test';
import { clearUnreadFixture, showThreeUnread } from '../notice-count-fixture.mts';
import { withProfileNames } from '../profile-names.ts';
import { ballotFixture, proposalFixture, session } from './governance-fixture.mts';
import { clearLaterEdition, clearOperations, clearSearch, current, earlier, markLaterEditionEffective,
  measure, operationsGuide, seedOperations, seedSearch, strategy } from './search-fixture.mts';
import { verify } from './screen.mts';

const root = '/work/search';
const actor = 'employee-author';
const query = 'q=supplier+onboarding';
const operationsQuery = 'q=supplier&teamId=team_operations';
const searchInput = (page) => page.getByRole('searchbox', { name: 'Search workspace' });
const group = (page, name) => page.getByRole('region', { name, exact: true });
const mock = (state) => ({
  1440: `docs/mockups/work/search/${state === 'default' ? 'index' : state}.png`,
  390: `docs/mockups/work/search/${state === 'default' ? 'mobile' : state + '-mobile'}.png`,
});
const browser = await chromium.launch();
let saved;
try {
  saved = seedSearch();
  await withProfileNames({ [actor]: { displayName: 'Avery Chen', teamIds: ['team_operations'] } }, async () => {
    const employee = await session(browser, 'employee');
    const operator = await session(browser, 'operator');
    const proposal = await proposalFixture(employee, operator, { documentId: strategy, title: 'Supplier onboarding process revision' });
    expect(proposal.version.number).toBe(4);
    await ballotFixture(operator, proposal);
    showThreeUnread(actor, strategy, current);

    function caseOf(state, filters, check, after, configure) {
      return { state, path: root + (filters ? '?' + filters : ''), role: 'employee', mockup: mock(state), viewportCapture: true,
        async before() {
          clearLaterEdition();
          clearOperations();
          configure?.();
        },
        async check(page) {
          await expect(page.getByRole('heading', { name: 'Search', level: 1 })).toBeVisible();
          await expect(page.getByRole('link', { name: 'Account for Avery Chen' })).toBeVisible();
          await expect(page.getByRole('link', { name: 'Notices, 3 unread' })).toBeVisible();
          await check(page);
        }, after };
    }

    await verify({ slug: 'search', desktopChromium: true, mobileHeight: 897, cases: [
      caseOf('default', '', async (page) => {
        await expect(searchInput(page)).toHaveValue('');
        await expect(page.getByRole('combobox', { name: 'Document editions', exact: true })).toHaveValue('effective');
        await expect(page.getByRole('link', { name: 'Clear filters' })).toHaveCount(0);
      }, async (page) => {
        await searchInput(page).fill('supplier onboarding');
        await page.getByRole('button', { name: 'Search', exact: true }).click();
        await expect(page).toHaveURL((url) => url.pathname === root && url.searchParams.get('q') === 'supplier onboarding');
        await expect(group(page, 'Documents').getByRole('link', { name: 'Supplier onboarding' })).toBeVisible();
      }),
      caseOf('earlier-editions', `${query}&kind=document&edition=historical`, async (page) => {
        const results = group(page, 'Earlier document editions');
        const links = results.getByRole('link', { name: 'Supplier onboarding', exact: true });
        await expect(links).toHaveCount(2);
        await expect(links.first()).toHaveAttribute('href', `/work/knowledge/${strategy}/versions/${current}`);
        await expect(links.last()).toHaveAttribute('href', `/work/knowledge/${strategy}/versions/${earlier}`);
        await expect(results.getByText('Strategy · v3 · Historical')).toBeVisible();
        await expect(results.getByText('Effective Nov 10, 2026')).toBeVisible();
        await expect(results.getByText('Effective Oct 10, 2026')).toBeVisible();
        const api = `/api/v1/search?${query}&kind=document&edition=historical&limit=1`;
        const first = await page.request.get(api);
        expect(first.status()).toBe(200);
        const initial = await first.json();
        expect(initial.items[0]).toMatchObject({ documentType: 'strategy', editionNumber: 3,
          target: { versionId: current }, effectiveAt: '2026-11-10T12:00:00.000Z' });
        const next = await page.request.get(`${api}&cursor=${encodeURIComponent(initial.nextCursor)}`);
        expect(next.status()).toBe(200);
        expect((await next.json()).items[0].target.versionId).toBe(earlier);
      }, async (page) => {
        await group(page, 'Earlier document editions').getByRole('link', { name: 'Supplier onboarding' }).last().click();
        await expect(page).toHaveURL(new RegExp(`/versions/${earlier}$`));
        await page.goBack();
        await expect(searchInput(page)).toHaveValue('supplier onboarding');
        await expect(page.getByRole('combobox', { name: 'Document editions', exact: true })).toHaveValue('historical');
      }, () => markLaterEditionEffective(proposal.version.id)),
      caseOf('no-results', `${query}&kind=decision`, async (page) => {
        await expect(page.getByRole('status')).toContainText('No decisions match this search');
        await expect(page.getByRole('link', { name: 'Search all record types' })).toHaveAttribute('href', `${root}?${query}`);
      }, async (page) => {
        await page.getByRole('link', { name: 'Search all record types' }).click();
        await expect(page.getByLabel('Record type')).toHaveValue('');
        await expect(group(page, 'Documents')).toBeVisible();
      }),
      caseOf('operations', operationsQuery, async (page) => {
        await expect(page.getByLabel('Scope')).toHaveValue('team_operations');
        const results = group(page, 'Documents');
        await expect(results.getByRole('listitem')).toHaveCount(2);
        const strategyRow = results.getByRole('listitem').filter({ has: page.getByRole('link', { name: 'Supplier onboarding', exact: true }) });
        const guideRow = results.getByRole('listitem').filter({ has: page.getByRole('link', { name: 'Supplier review handoff', exact: true }) });
        await expect(strategyRow.getByText('Operations', { exact: true })).toBeVisible();
        await expect(strategyRow.getByText('Effective Nov 10, 2026', { exact: true })).toBeVisible();
        await expect(guideRow.getByText('Operations', { exact: true })).toBeVisible();
        await expect(guideRow.getByText('Effective Nov 7, 2026', { exact: true })).toBeVisible();
        const response = await page.request.get(`/api/v1/search?${operationsQuery}`);
        expect(response.status()).toBe(200);
        const { items } = await response.json();
        expect(items.filter(({ target }) => target.type === 'document')).toEqual([
          expect.objectContaining({ title: 'Supplier onboarding', teamLabel: 'Operations', effectiveAt: '2026-11-10T12:00:00.000Z' }),
          expect.objectContaining({ title: 'Supplier review handoff', teamLabel: 'Operations', effectiveAt: '2026-11-07T12:00:00.000Z' }),
        ]);
        await expect(results.getByRole('link', { name: 'Supplier review handoff' })).toHaveAttribute('href', new RegExp(`/${operationsGuide}$`));
        await expect(page.getByRole('link', { name: 'Clear filters' })).toHaveAttribute('href', `${root}?q=supplier`);
      }, async (page) => {
        await page.getByRole('link', { name: 'Clear filters' }).click();
        await expect(searchInput(page)).toHaveValue('supplier');
        await expect(page.getByLabel('Scope')).toHaveValue('');
      }, seedOperations),
      caseOf('supplier-onboarding', query, async (page) => {
        await expect(group(page, 'Documents').getByRole('link', { name: 'Supplier onboarding', exact: true }))
          .toHaveAttribute('href', `/work/knowledge/${strategy}/versions/${current}`);
        const proposals = group(page, 'Proposals');
        await expect(proposals.getByRole('link', { name: 'Supplier onboarding process revision' })).toHaveAttribute('href', proposal.proposal.path);
        await expect(proposals).toContainText('Strategy revision · Candidate v4');
        await expect(proposals).toContainText('Voting open');
        const measures = group(page, 'Measures');
        await expect(measures.getByRole('listitem')).toHaveCount(1);
        await expect(measures.getByRole('link', { name: 'Application review time' })).toHaveAttribute('href', `/work/progress/measures/${measure}`);
        await expect(measures).toContainText('Target from v3');
      }, async (page) => {
        await group(page, 'Measures').getByRole('link', { name: 'Application review time' }).click();
        await expect(page).toHaveURL(new RegExp(`/measures/${measure}$`));
      }),
      { state: 'unavailable-scope', role: 'supplier', path: `${root}?q=supplier&teamId=team_operations`, status: 404, async check(page) {
        await expect(page.getByRole('status')).toContainText('Search unavailable');
        await expect(page.getByRole('link', { name: 'Supplier review handoff' })).toHaveCount(0);
      } },
      { state: 'supplier-visible-results', role: 'supplier', path: `${root}?${query}`, async check(page) {
        await expect(group(page, 'Documents').getByRole('link', { name: 'Supplier onboarding', exact: true })).toBeVisible();
        await expect(page.getByRole('link', { name: 'Supplier review handoff' })).toHaveCount(0);
      } },
      { state: 'limited-participant', role: 'applicant', path: root, status: 404, async check(page) {
        await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
      } },
      { state: 'session-required', role: 'visitor', path: `${root}?${query}`, async check(page) {
        await expect(page).toHaveURL((url) => url.pathname === '/sign-in' && url.searchParams.get('continue') === `${root}?${query}`);
      } },
    ] });
  });
} finally {
  try {
    if (saved) {
      clearUnreadFixture();
      clearSearch(saved);
    }
  } finally {
    await browser.close();
  }
}
