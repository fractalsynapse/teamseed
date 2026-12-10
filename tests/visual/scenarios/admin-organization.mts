import { randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';
import { completeNeutralSignIn, enterNeutralProvider, provisionNeutralOperator } from '../../acceptance/neutral-fixture.ts';
import { verify } from './screen.mts';
import { requirePhaseOneCaptures, riverbendProfile } from './phase-1-references.mts';

if (!riverbendProfile) {
  throw new Error('Run Organization settings captures through the neutral single-stack audit.');
}
const operator = await provisionNeutralOperator();
const path = '/work/admin/organization';
const settings = '/api/v1/admin/organization';
const references = 'docs/split-mockups/work/admin/organization';
const external = process.env.TEAMSEED_PUBLIC_READER_ORIGIN;
const save = (page) => page.getByRole('button', { name: 'Save settings' });
const name = (page) => page.getByLabel('Cooperative name');
const current = (page) => page.getByRole('link', { name: 'Open public library' });
const ownReader = new URL('/record', process.env.TEAMSEED_ACCEPTANCE_ORIGIN).href;

async function authenticate(page, destination) {
  await page.goto(destination);
  await enterNeutralProvider(page);
  await completeNeutralSignIn(page, operator);
  await expect(page).toHaveURL(destination);
}

async function resetSettings(page) {
  const read = await page.request.get(settings);
  expect(read.status()).toBe(200);
  const { profile, revision } = await read.json();
  if (profile.name === 'Riverbend Cooperative' && profile.publicReaderMode === 'built_in') return;
  await page.goto('/work/account');
  const csrf = await page.locator('input[name="csrf"]').inputValue();
  const restored = await page.request.put(settings, {
    data: { name: 'Riverbend Cooperative', publicReaderMode: 'built_in', expectedRevision: revision },
    headers: { 'X-CSRF-Token': csrf, 'Idempotency-Key': randomUUID() },
  });
  expect(restored.status()).toBe(200);
}

function scenario(state, desktop, mobile, check, after) {
  return { state, path, role: 'operator', mockup: { 1440: `${references}/${desktop}.png`, 390: `${references}/${mobile}.png` },
    async check(page) {
      const navigation = page.getByRole('navigation', { name: 'Organization settings' });
      await expect(navigation.getByRole('link', { name: 'Profile' })).toHaveAttribute('aria-current', 'page');
      await expect(navigation.getByRole('link', { name: 'Branding' })).toBeVisible();
      await expect(navigation.getByRole('link', { name: 'Sign-in options' })).toBeVisible();
      await check(page);
    }, after };
}

const cases = external ? [
  scenario('built-in', 'index', 'mobile', async (page) => {
    await expect(name(page)).toHaveValue('Riverbend Cooperative');
    await expect(page.getByRole('radio', { name: /Use Teamseed/ })).toBeChecked();
    await expect(current(page)).toHaveAttribute('href', ownReader);
  }),
  scenario('external-saved', 'external', 'external-mobile', async (page) => {
    await page.getByRole('radio', { name: /Use your website/ }).check();
    await save(page).click();
    await expect(page.getByRole('status')).toHaveText(/Organization settings saved/);
    await expect(current(page)).toHaveAttribute('href', new URL('/record', external).href);
  }, resetSettings),
  scenario('conflict', 'conflict', 'conflict-mobile', async (page) => {
    const other = await page.context().browser().newPage({ baseURL: process.env.TEAMSEED_ACCEPTANCE_ORIGIN });
    try {
      await authenticate(other, path);
      await save(other).click();
      await expect(other.getByRole('status')).toHaveText(/Organization settings saved/);
    } finally { await other.close(); }
    await name(page).fill('Riverbend Food Cooperative');
    await page.getByRole('radio', { name: /Use your website/ }).check();
    await save(page).click();
    await expect(page.getByRole('alert')).toHaveText(/Organization settings changed/);
    await expect(save(page)).toBeDisabled();
    await expect(current(page)).toHaveAttribute('href', ownReader);
  }, async (page) => {
    await page.getByRole('button', { name: 'Review current settings' }).click();
    await expect(save(page)).toBeEnabled();
    await expect(name(page)).toHaveValue('Riverbend Food Cooperative');
  }),
  scenario('retryable-save', 'save-error', 'save-error-mobile', async (page) => {
    await name(page).fill('Riverbend Food Cooperative');
    await page.route(settings, (route) => route.fulfill({ status: 503, json: { code: 'unavailable', message: 'Please retry.' } }), { times: 1 });
    await save(page).click();
    await expect(page.getByRole('alert')).toHaveText(/Save is temporarily unavailable/);
    await expect(name(page)).toHaveValue('Riverbend Food Cooperative');
    await expect(current(page)).toHaveAttribute('href', ownReader);
  }, async (page) => {
    await save(page).click();
    await expect(page.getByRole('status')).toHaveText(/Organization settings saved/);
    await resetSettings(page);
  }),
] : [scenario('external-unavailable', 'unavailable', 'unavailable-mobile', async (page) => {
  await expect(page.getByRole('radio', { name: /Use your website/ })).toBeDisabled();
  await expect(current(page)).toHaveAttribute('href', ownReader);
})];

const captures = await verify({ slug: 'admin-organization', variant: external ? 'riverbend-external-configured' : 'riverbend-built-in-only',
  desktop: [1440, 868], mobileHeight: 844, desktopContext: true, authenticate, cases });
requirePhaseOneCaptures('admin-organization', captures);
