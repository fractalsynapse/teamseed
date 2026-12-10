import { chromium, expect } from '@playwright/test';
import { membershipDeadline } from '../../../packages/ui/src/work/membership-labels.ts';
import { clearUnreadFixture, showMembershipNotices } from '../notice-count-fixture.mts';
import { withProfileNames } from '../profile-names.ts';
import { withReferenceTime } from '../reference-time.mts';
import { addCustomerAfterOpening, clearOverviewRows, customerMembership, investorMembership,
  linkSecondaryPlatfolio, openSupplierBallot, organization, overviewAt, participant, seedOverviewDraft, showInvestorHolding,
  signInMethods, withOverviewPreferences } from './account-overview-fixture.mts';
import { session } from './governance-fixture.mts';
import { paintWorkspaceAtReferenceWidths, verify } from './screen.mts';

const root = '/work/account';
const folder = 'docs/mockups/work/account';
const name = 'Avery Chen';
const ballotTitle = 'Vote on the Supplier onboarding revision';
const memberships = (page) => page.getByRole('region', { name: 'Memberships', exact: true });
const priority = (page) => page.getByRole('region', { name: ballotTitle });

const browser = await chromium.launch();
let author;
let linkedForTest;
let seededOverview;
try {
  await withProfileNames({ [participant]: name }, async () => {
    author = await session(browser, 'employee');
    const account = await author.read('getSession');
    const alreadyLinked = account.identities.some(({ provider }) => provider === 'platfolio');
    if (!alreadyLinked) {
      await linkSecondaryPlatfolio(author.page);
      const linked = await author.read('getSession');
      linkedForTest = linked.identities.find(({ provider }) => provider === 'platfolio')?.id;
      expect(linkedForTest).toBeTruthy();
    }

    seededOverview = seedOverviewDraft();
    const operator = await session(browser, 'operator');
    const ballot = await openSupplierBallot(author, operator);
    addCustomerAfterOpening();
    await withReferenceTime(overviewAt, () => withOverviewPreferences(author, async (topics) => {
      function scenario(state, { mobile = false, investor = false, interact, after } = {}) {
        const images = state === 'default' ? { 1440: `${folder}/index.png`, 390: `${folder}/mobile.png` }
          : { 1440: `${folder}/${state}.png`, ...(mobile ? { 390: `${folder}/${state}-mobile.png` } : {}) };
        return {
          state, role: 'employee', path: root, mockup: images, viewportCapture: true, width: mobile || state === 'default' ? undefined : 1440,
          async before() {
            showInvestorHolding(investor);
            await author.write('saveNoticePreferences', { enabledTopics: topics }, {}, 200, 'PUT');
            clearUnreadFixture();
            showMembershipNotices(participant, [customerMembership, 'mem_fixture_supplier', 'mem_fixture_employee']);
          },
          async check(page) {
            await expect(page.getByRole('heading', { name: 'Account', level: 1 })).toBeVisible();
            const tabs = page.getByRole('navigation', { name: 'Account' });
            await expect(tabs.getByRole('link')).toHaveText(['Overview', 'Membership', 'Notices', 'Agent grants']);
            await expect(page.getByRole('link', { name: 'Notices, 3 unread' })).toBeVisible();
            await expect(priority(page)).toContainText(`Supplier chamber · ${organization}`);
            await expect(priority(page).locator('time')).toHaveAttribute('datetime', ballot.closesAt);
            await expect(priority(page).locator('time')).toHaveText(`Closes ${membershipDeadline(ballot.closesAt)}`);
            await expect(priority(page).getByRole('link', { name: 'Review ballot' })).toHaveAttribute('href', ballot.path);
            const rows = memberships(page).getByRole('listitem');
            await expect(rows).toHaveCount(investor ? 4 : 3);
            await expect(rows.nth(0).getByRole('link', { name: 'Customer' })).toBeVisible();
            await expect(rows.nth(0)).toContainText(`${organization} · Level 1`);
            await expect(rows.nth(1).getByRole('link', { name: 'Supplier' })).toBeVisible();
            await expect(rows.nth(1)).toContainText(`${organization} · Level 2`);
            await expect(rows.nth(2).getByRole('link', { name: 'Employee' })).toBeVisible();
            await expect(rows.nth(2)).toContainText('Fractal Synapse');
            if (investor) {
              await expect(rows.nth(3)).toContainText('Individual membership');
              await expect(rows.nth(3).getByRole('link', { name: 'Investor' })).toBeVisible();
              const data = await (await page.request.get('/api/v1/me')).json();
              expect(data.memberships).toContainEqual(expect.objectContaining({ id: investorMembership, class: 'investor', state: 'active' }));
            }
            await expect(signInMethods(page).getByText(`${name} · ${organization}`, { exact: true })).toBeVisible();
            await expect(signInMethods(page).getByText('In use', { exact: true })).toBeVisible();
            await expect(page.getByRole('checkbox', { name: 'Proposals' })).not.toBeChecked();
            await expect(page.getByRole('checkbox', { name: 'Progress updates' })).toBeChecked();
            await interact?.(page);
          },
          async prepareImage(page) {
            if (state === 'preferences-saved') await paintWorkspaceAtReferenceWidths(page);
            await page.mouse.move(1, 1);
            await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
          },
          after,
        };
      }

      await verify({ slug: 'account', variant: 'overview', desktopChromium: true, desktop: [1440, 1098], mobileHeight: 1366, cases: [
        scenario('default', { async after(page) {
          await priority(page).getByRole('link', { name: 'Review ballot' }).click();
          await expect(page).toHaveURL((url) => url.pathname === ballot.path);
          await expect(page.getByRole('region', { name: 'Your vote' })).toContainText(organization);
        } }),
        scenario('investor-active', { investor: true, async after(page) {
          await memberships(page).getByRole('link', { name: 'Investor' }).click();
          await expect(page).toHaveURL(/\/chambers\/chamber_investor$/);
          await expect(page.getByRole('heading', { name: 'Investor chamber', level: 1 })).toBeVisible();
        } }),
        scenario('preferences-saved', { async interact(page) {
          await page.getByRole('checkbox', { name: 'Proposals' }).check();
          await page.getByRole('checkbox', { name: 'Publications' }).uncheck();
          await page.getByRole('button', { name: 'Save preferences' }).click();
          await expect(page.getByRole('status')).toHaveText('Preferences saved.');
          await expect(page.getByRole('link', { name: 'Notices, 3 unread' })).toBeVisible();
          const preferences = await author.read('getNoticePreferences');
          expect(preferences.enabledTopics).toEqual(expect.arrayContaining(['proposal', 'ballot', 'progress_update', 'membership']));
          expect(preferences.enabledTopics).not.toContain('publication');
          expect((await author.read('getSession')).unreadNoticeCount).toBe(3);
        } }),
        scenario('unlink-platfolio', { async interact(page) {
          await signInMethods(page).getByRole('button', { name: 'Unlink Platfolio', exact: true }).click();
          await expect(signInMethods(page).getByRole('heading', { name: 'Unlink Platfolio?' })).toBeFocused();
          await expect(signInMethods(page).getByRole('button', { name: 'Review details' })).toBeVisible();
          await expect(signInMethods(page).getByRole('button', { name: 'Unlink Platfolio', exact: true })).toBeDisabled();
          await expect(signInMethods(page).getByRole('button', { name: 'Confirm unlink', exact: true })).toBeEnabled();
          await expect(memberships(page)).toBeVisible();
          await expect(priority(page)).toBeVisible();
        }, async after(page) {
          await signInMethods(page).getByRole('button', { name: 'Cancel', exact: true }).click();
          await expect(signInMethods(page).getByRole('button', { name: 'Unlink Platfolio', exact: true })).toBeFocused();
        } }),
      ] });
    }));
  });
} finally {
  try {
    if (linkedForTest) await author.write('unlinkIdentity', undefined, { identityId: linkedForTest });
  } finally {
    if (seededOverview) {
      clearUnreadFixture();
      clearOverviewRows(seededOverview);
    }
    await browser.close();
  }
}
