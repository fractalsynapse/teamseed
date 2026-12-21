import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { chromium, expect } from '@playwright/test';
import { origin } from './live-clients.ts';
import { completeNeutralSignIn, enterNeutralProvider, provisionNeutralOperator } from './neutral-fixture.ts';

const neutral = process.env.TEAMSEED_ORGANIZATION_NAME === 'Riverbend Cooperative' && process.env.TEAMSEED_AUDIT_FIXTURE !== 'fractalsynapse';
const get = (path: string) => fetch(new URL(path, origin), { redirect: 'manual' });

test('a fresh installation has its own profile and reader with corporate fixtures disabled', { skip: !neutral }, async () => {
  const response = await get('/api/v1/public/workspace');
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { name: 'Riverbend Cooperative', appOrigin: origin.origin,
    publicReaderMode: 'built_in', publicRecordOrigin: origin.origin,
    signInOptions: [{ provider: 'teamseed', label: 'Use your cooperative account' }] });
  const home = await get('/');
  assert.ok([302, 303, 307].includes(home.status));
  assert.equal(home.headers.get('location'), '/sign-in');
  const publicPaths = ['/what-we-do', '/purpose', '/cooperative', '/cooperative/membership', '/cooperative/membership/investors',
    '/get-involved', '/api/v1/public/site', '/api/v1/public/records/individual-ownership', '/record/individual-ownership'];
  for (const path of publicPaths) assert.equal((await get(path)).status, 404, path);
  assert.deepEqual((await (await get('/api/v1/public/records')).json()).items, []);
  assert.match(await (await get('/api/v1/public/knowledge-export')).text(), /^# Riverbend Cooperative public knowledge pack/);
  const book = await get('/record');
  assert.equal(book.status, 200);
  assert.match(await book.text(), /Riverbend Cooperative/);
});

test('a provisioned neutral operator resumes settings after bundled SSO', { skip: !neutral }, async () => {
  const operator = await provisionNeutralOperator();

  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ baseURL: origin.href });
    await page.goto('/work/admin/organization');
    await enterNeutralProvider(page);
    const providerLogoPath = await page.locator('.teamseed-provider-name img.logo').getAttribute('src');
    const providerIconPath = await page.locator('head link[rel="icon"]').getAttribute('href');
    assert.ok(providerLogoPath);
    assert.ok(providerIconPath);
    const [providerLogo, providerIcon] = await Promise.all([providerLogoPath, providerIconPath].map(path =>
      page.request.get(new URL(path, page.url()).href)));
    assert.equal(providerLogo.status(), 200);
    assert.equal(providerIcon.status(), 200);
    const suppliedLogo = await readFile(new URL('../../packages/ui/src/assets/teamseed-logo.png', import.meta.url));
    assert.deepEqual(await providerLogo.body(), suppliedLogo);
    assert.deepEqual(await providerIcon.body(), await readFile(new URL('../../profiles/cooperative/deployment/theme/login/resources/img/favicon.ico', import.meta.url)));
    await completeNeutralSignIn(page, operator);
    await expect(page).toHaveURL(new URL('/work/admin/organization', origin).href);
    const favicon = page.locator('head link[rel="icon"][type="image/png"]');
    const iconPath = await favicon.getAttribute('href');
    assert.ok(iconPath);
    const icon = await page.request.get(iconPath);
    assert.equal(icon.status(), 200);
    assert.match(icon.headers()['content-type'], /^image\/png(?:;|$)/);
    assert.deepEqual(await icon.body(), suppliedLogo);
    await expect(page.locator('header .cooperative-brand img.logo')).toHaveAttribute('src', iconPath);
    await expect(page.getByLabel('Cooperative name')).toHaveValue('Riverbend Cooperative');
    await expect(page.getByRole('radio', { name: /Use your website/ })).toBeDisabled();
    await page.getByLabel('Cooperative name').fill('Riverbend Food Cooperative');
    await page.getByRole('button', { name: 'Save settings' }).click();
    await expect(page.getByText('Organization settings saved', { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByLabel('Cooperative name')).toHaveValue('Riverbend Food Cooperative');
    await expect(page.getByRole('link', { name: 'Public site' })).toHaveAttribute('href', new URL('/record', origin).href);
    const fresh = await browser.newPage({ baseURL: origin.href });
    await fresh.goto('/sign-in');
    await expect(fresh.getByRole('banner').getByText('Riverbend Food Cooperative')).toBeVisible();
    await expect(fresh.locator('head link[rel="icon"]')).toHaveAttribute('href', iconPath);
    await expect(fresh.locator('header .cooperative-brand img.logo')).toHaveAttribute('src', iconPath);
    await fresh.goto('/record');
    await expect(fresh.locator('head link[rel="icon"]')).toHaveAttribute('href', iconPath);
    await expect.poll(async () => {
      await fresh.goto('/sign-in?provider=teamseed');
      return await fresh.getByRole('heading', { name: 'Sign in to your account' }).isVisible() &&
        fresh.getByText('Sign in with the account Riverbend Food Cooperative set up for you.').isVisible();
    }, { timeout: 12_000 }).toBe(true);
    await fresh.goto('/sign-in/recovery?continue=%2Fwork%2Fadmin%2Forganization');
    await fresh.getByRole('link', { name: 'Reset Teamseed password' }).click();
    await expect(fresh.getByRole('link', { name: 'Forgot password?' })).toBeVisible();
    await completeNeutralSignIn(fresh, operator);
    await expect(fresh).toHaveURL(new URL('/work/admin/organization', origin).href);
  } finally { await browser.close(); }
});
