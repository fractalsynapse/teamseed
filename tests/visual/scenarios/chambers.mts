import { expect } from '@playwright/test';
import { paintWorkspaceAtReferenceWidths, verify } from './screen.mts';
import { sql } from '../db.mts';
import { clearNorthlineCustomer, stageNorthlineCustomer } from './account-membership-fixtures.mts';
import { clearUnreadFixture, showThreeUnread } from '../notice-count-fixture.mts';
import { withProfileNames } from '../profile-names.ts';

const path = '/work/governance/chambers';
const api = '/api/v1/chambers';
const names = ['Employee', 'Customer', 'Supplier', 'Investor'];
const chamberPath = name => path + '/chamber_' + name.toLowerCase();
const cards = page => page.getByRole('list', { name: 'Cooperative chambers' });
const membership = {
  Employee: 'Employee at Fractal Synapse',
  Customer: 'Representing Northline Systems',
  Supplier: 'Representing Northline Systems',
  Investor: 'Individual membership',
};
const person = 'employee-author';

try {
  stageNorthlineCustomer();
  sql(`BEGIN;
    INSERT INTO membership_representations (id,membership_id,organization_id,participant_id,created_by,reason)
      SELECT 'parity_chamber_card_supplier',id,organization_id,'${person}','governance-operator','Review the complete chamber directory'
      FROM memberships WHERE id='mem_fixture_supplier';
    INSERT INTO memberships(id,workspace_id,participant_id,class,state,source,effective_at)
      SELECT 'parity_chambers_investor',workspace_id,participant_id,'investor','active','investor_admission',now()
      FROM memberships WHERE id='mem_fixture_employee';
    COMMIT;`);
  showThreeUnread(person, 'doc_supplier_onboarding', 'ver_supplier_onboarding_3');
  await withProfileNames({ [person]: 'Avery Chen' }, () => verify({
    slug: 'chambers', variant: 'catalog', desktopChromium: true, partialRaster: false, desktop: [1440, 850], mobileHeight: 1240,
    cases: [
      { state: 'default', role: 'employee', path, viewportCapture: true, prepareImage: paintWorkspaceAtReferenceWidths,
        mockup: { 1440: 'docs/mockups/work/governance/chambers/index.png', 390: 'docs/mockups/work/governance/chambers/mobile.png' },
        async check(page) {
          await expect(cards(page).getByRole('heading')).toHaveText(names.map(name => name + ' chamber →'));
          for (const name of names) {
            const title = page.getByRole('heading', { name: name + ' chamber', exact: true });
            const card = cards(page).getByRole('listitem').filter({ has: title });
            await expect(card.getByText('Active', { exact: true })).toBeVisible();
            await expect(card.getByText(membership[name], { exact: true })).toBeVisible();
            await expect(card.getByRole('link', { name: name + ' chamber' })).toHaveAttribute('href', chamberPath(name));
          }
        },
        async after(page) {
          for (const name of names) {
            await cards(page).getByRole('link', { name: name + ' chamber' }).click();
            await expect(page).toHaveURL(chamberPath(name));
            await expect(page.getByRole('heading', { name: name + ' chamber', level: 1 })).toBeVisible();
            await page.goBack();
          }
        },
      },
      { state: 'single-capacity', role: 'supplier', path, async check(page) {
        await expect(cards(page).getByText('Active', { exact: true })).toHaveCount(1);
        await expect(cards(page).getByText('No membership in this chamber.')).toHaveCount(3);
        const response = await page.request.get(api);
        expect(response.status()).toBe(200);
        const { items } = await response.json();
        expect(items.filter(item => item.memberships.length > 0).map(item => item.class)).toEqual(['supplier']);
      }},
      { state: 'no-membership', role: 'operator', path, async check(page) {
        await expect(cards(page).getByText('No membership in this chamber.')).toHaveCount(4);
        await expect(cards(page).getByText('Active', { exact: true })).toHaveCount(0);
      }},
      { state: 'unauthorized', role: 'applicant', path, status: 404, async check(page) {
        await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
        expect((await page.request.get(api)).status()).toBe(403);
      }},
    ],
  }));
} finally {
  clearUnreadFixture();
  sql(`BEGIN;
    DELETE FROM membership_representations WHERE id='parity_chamber_card_supplier';
    DELETE FROM memberships WHERE id='parity_chambers_investor';
    COMMIT;`);
  clearNorthlineCustomer();
}
