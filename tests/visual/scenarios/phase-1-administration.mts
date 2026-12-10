import { expect } from '@playwright/test';
import { completeNeutralSignIn, enterNeutralProvider, provisionNeutralOperator } from '../../acceptance/neutral-fixture.ts';
import { verify } from './screen.mts';
import { requirePhaseOneCaptures, riverbendProfile } from './phase-1-references.mts';

if (!riverbendProfile) throw new Error('Run neutral Administration captures through the neutral single-stack audit.');
const operator = await provisionNeutralOperator();
const path = '/work/admin';
const dir = 'docs/split-mockups/work/admin';
const captures = await verify({
  slug: 'administration', variant: 'riverbend-no-pending-admission', desktopContext: true, mobileHeight: 1050,
  async authenticate(page, destination) {
    await page.goto(destination);
    await enterNeutralProvider(page);
    await completeNeutralSignIn(page, operator);
    await expect(page).toHaveURL(destination);
  },
  cases: [{
    state: 'without-pending-admissions', role: 'operator', path, viewportCapture: true,
    mockup: { 1440: dir + '/index.png', 390: dir + '/mobile.png' },
    async check(page) {
      await expect(page.getByRole('region', { name: 'Investor admission to review' })).toHaveCount(0);
      const destinations = page.getByRole('navigation', { name: 'Cooperative administration' });
      await expect(destinations.getByRole('listitem')).toHaveCount(7);
    },
    async after(page) {
      await page.getByRole('link', { name: 'Organization settings' }).click();
      await expect(page).toHaveURL(path + '/organization');
      await expect(page.getByLabel('Cooperative name')).toHaveValue('Riverbend Cooperative');
    },
  }],
});
requirePhaseOneCaptures('administration', captures);
