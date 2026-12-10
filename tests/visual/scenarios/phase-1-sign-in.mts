import { expect } from '@playwright/test';
import { verify } from './screen.mts';
import { requirePhaseOneCaptures, riverbendProfile } from './phase-1-references.mts';

const references = 'docs/split-mockups/sign-in';
const slug = process.argv[2];
if (!riverbendProfile) {
  throw new Error('Run the Riverbend sign-in captures through the neutral single-stack audit.');
}

const cases = {
  'sign-in': [{ state: 'bundled-only', path: '/sign-in', mockup: { 1280: `${references}/index.png`, 390: `${references}/mobile.png` },
    async check(page) {
      await expect(page.getByRole('heading', { name: 'Sign in to Teamseed' })).toBeVisible();
      await expect(page.getByRole('banner').getByText('Riverbend Cooperative')).toBeVisible();
      await expect(page.getByRole('link', { name: 'Continue with Platfolio' })).toHaveCount(0);
      await expect(page.getByRole('link', { name: 'Trouble signing in?' })).toHaveAttribute('href', '/sign-in/recovery');
    }, async after(page) {
      await page.getByRole('link', { name: 'Use your Teamseed account' }).click();
      await expect(page.getByRole('heading', { name: 'Sign in to your account' })).toBeVisible();
    } }],
  'account-recovery': [{ state: 'bundled-only', path: '/sign-in/recovery', mockup: { 1280: `${references}/recovery/index.png`, 390: `${references}/recovery/mobile.png` },
    async check(page) {
      await expect(page.getByRole('heading', { name: 'Recover sign-in' })).toBeVisible();
      await expect(page.getByRole('banner').getByText('Riverbend Cooperative')).toBeVisible();
      await expect(page.getByRole('link', { name: 'Back to sign in' })).toHaveAttribute('href', '/sign-in');
      await expect(page.getByRole('link', { name: 'Recover a linked account' })).toHaveCount(0);
    }, async after(page) {
      await page.getByRole('link', { name: 'Reset Teamseed password' }).click();
      await expect(page.getByRole('heading', { name: 'Reset your password' })).toBeVisible();
    } }],
};

if (!Object.hasOwn(cases, slug)) throw new Error('Choose sign-in or account-recovery.');
const captures = await verify({ slug, variant: 'riverbend-no-broker', desktop: [1280, 750], mobileHeight: 750,
  desktopContext: true, cases: cases[slug] });
requirePhaseOneCaptures(slug, captures);
