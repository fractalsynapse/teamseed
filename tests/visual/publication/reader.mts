import { resolve } from 'node:path';
import { websiteVisualOrigin } from '../session.mts';
import { expect } from '@playwright/test';
import { verify } from '../scenarios/screen.mts';

const pair = (folder, wide, compact = `${wide}-mobile`) => ({
  1440: `docs/mockups/record/${folder}/${wide}.png`,
  390: `docs/mockups/record/${folder}/${compact}.png`,
});
const defaults = (folder) => pair(folder, 'index', 'mobile');
const website = websiteVisualOrigin();
const websiteMockup = (file: string) => resolve(process.env.TEAMSEED_WEBSITE_CHECKOUT ?? '../fractalsynapse-website', 'docs/mockups/404', file);
const unavailable = website
  ? { 1440: websiteMockup('index.png'), 390: websiteMockup('mobile.png') }
  : { 1440: 'docs/split-mockups/phase-6/404/fractal-synapse-desktop.png', 390: 'docs/split-mockups/phase-6/404/fractal-synapse-mobile.png' };
const references = {
  'accessible-ai': { 1440: 'docs/mockups/record/accessible-ai/index.png' },
  bylaws: defaults('bylaws'),
  'environment-and-communities': { 1440: 'docs/mockups/record/environment-and-communities/index.png' },
  'guided-self-hosted-deployment': defaults('guided-self-hosted-deployment'),
  'individual-ownership': pair('individual-ownership', 'published'),
  'pilot-self-hosted-deployments': defaults('pilot-self-hosted-deployments'),
  purpose: defaults('purpose'),
  'before-v4': pair('supplier-onboarding', 'before-v4-publication'),
  'published-v4': pair('supplier-onboarding', 'current-edition-v4'),
  'published-decision': pair('supplier-onboarding-v4-decision', 'published-decision'),
  'decision-after-withdrawal': pair('supplier-onboarding-v4-decision', 'decision-after-withdrawal'),
  'individual-ownership-exact': defaults('individual-ownership/versions/ver_individual_ownership_1'),
  'earlier-v3': pair('supplier-onboarding/versions/ver_supplier_onboarding_3', 'earlier-edition-v3'),
  'earlier-link-after-withdrawal': pair('supplier-onboarding/versions/ver_supplier_onboarding_3', 'earlier-link-after-withdrawal'),
  'current-v4-exact': defaults('supplier-onboarding/versions/ver_supplier_onboarding_4'),
  'withdrawn-link': unavailable,
  'not-found': unavailable,
};

const publicCase = (state, path) => ({
  state, path, mockup: references[state], role: 'visitor', warmDesktop: true, warmPath: '/',
  pageEnd: (page) => page.getByRole('contentinfo'),
});

export const publicReader = (state, path, check) => ({
  ...publicCase(state, path),
  async check(page, { width }) {
    const disclosure = page.locator('details[data-book-contents]');
    const navigation = page.getByRole('navigation', { name: 'Contents', exact: true });
    if (width === 390) {
      await expect(disclosure).not.toHaveAttribute('open');
      await disclosure.locator('summary').click();
      await expect(navigation).toBeVisible();
      await disclosure.locator('summary').click();
      await expect(disclosure).not.toHaveAttribute('open');
    } else await expect(navigation).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Document navigation' })
      .getByRole('link', { name: 'Governance documents', exact: true })).toHaveAttribute('href', '/record');
    await check(page);
  },
});

export const publicUnavailable = (state, path) => ({
  ...publicCase(state, path),
  // The unavailable artwork rasterizes the buttons at the target viewport on first paint.
  warmDesktop: false,
  warmPath: undefined,
  status: 404,
  async check(page) {
    const main = page.getByRole('main');
    await expect(main.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
    await expect(main.getByRole('link', { name: website ? 'Back to homepage' : 'Back to Teamseed' })).toHaveAttribute('href', '/');
    await expect(main.getByRole('link', { name: 'Browse governance documents' })).toHaveAttribute('href', '/record');
    await expect(main.getByRole('button', { name: 'Copy citation' })).toHaveCount(0);
  },
});

export async function capturePublicReaders(variant, cases, options = {}) {
  await verify({ slug: 'public-edition', variant, cases, desktopChromium: true, ...options });
}

export async function captureBeforeSupplierPublication() {
  const path = '/record/supplier-onboarding';
  await capturePublicReaders('before-supplier-publication', [publicReader('before-v4', path, async (page) => {
    await expect(page.getByText('Current publication', { exact: true })).toBeVisible();
    await expect(page.getByText('Edition 3', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Read exact edition', exact: true })).toHaveAttribute('href',
      `${path}/versions/ver_supplier_onboarding_3`);
    await expect(page.getByRole('heading', { name: 'Other editions' })).toHaveCount(0);
    await expect(page.getByRole('main')).toContainText('15 business days');
  })]);
}
