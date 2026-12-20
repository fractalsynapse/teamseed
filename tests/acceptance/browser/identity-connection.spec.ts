import { expect, test, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { apiEndpoint } from '../../../packages/ui/src/site/api-client.ts';
import { expandPath } from '@fractalsynapse/treeseed/web/paths';
import { signIn } from './sign-in.ts';

test('the local broker editor lists only provisioned choices and keeps unconfigured input out of the form', async ({ page }) => {
  await signIn(page, '/work/admin/identity', 'operator');
  const options = (connectionId: string) => expandPath(apiEndpoint('listIdentityConnectionOptions'), { connectionId });
  const response = await page.request.get(options('connection_platfolio'));
  expect(response.status()).toBe(200);
  expect(response.headers()['cache-control']).toBe('private, no-store');
  expect(await response.json()).toEqual({ items: [] });
  expect((await page.request.get(options('connection_missing'))).status()).toBe(404);
  await page.getByRole('link', { name: 'Edit settings' }).click();
  await expect(page.getByRole('heading', { name: 'Edit Platfolio connection' })).toBeVisible();
  await expect(page.getByText('No editable HTTPS broker configuration is provisioned', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save configuration' })).toHaveCount(0);
});

test('a live broker test can verify a configuration and restore it after disabling', async ({ page, browser, isMobile }) => {
  test.skip(isMobile || process.env.TEAMSEED_IDENTITY_MUTATIONS !== '1', 'Run the broker mutation proof on the isolated Compose project after browser regression checks.');
  await signIn(page, '/work/account', 'operator');
  const origin = new URL(page.url()).origin;
  const csrf = await page.locator('input[name="csrf"]').inputValue();
  const connections = apiEndpoint('listIdentityConnections');
  const { items: [connection] } = await (await page.request.get(connections)).json();
  const rejected = await page.request.put(expandPath(apiEndpoint('saveIdentityConnection'), { connectionId: connection.id }), {
    headers: { 'X-CSRF-Token': csrf, 'Idempotency-Key': randomUUID() },
    data: { expectedRevision: connection.revision, issuer: 'https://unprovisioned.example.invalid/realm',
      clientId: connection.clientId, credentialRef: 'unprovisioned_reference' },
  });
  expect(rejected.status()).toBe(422);
  expect((await (await page.request.get(connections)).json()).items[0]).toEqual(connection);
  await page.goto('/work/admin/identity');
  async function verify(target: Page) {
    await target.getByRole('link', { name: /^(Run )?test sign-in$/i }).click();
    await expect(target).toHaveURL(/\/realms\/platfolio-local\//);
    const password = target.getByLabel('Password', { exact: true });
    await expect(password).toBeVisible();
    const username = target.getByLabel('Username or email', { exact: true });
    if (await username.isVisible()) await username.fill('supplier-delegate');
    else await expect(target.getByRole('textbox', { name: '', exact: true })).toHaveValue('supplier-delegate');
    await password.fill('local-platfolio-fixture');
    await target.getByRole('button', { name: 'Sign In' }).click();
    await expect(target.getByText('Broker test passed.', { exact: false })).toBeVisible();
    await target.getByRole('button', { name: 'Verify connection' }).click();
    await expect(target.getByText('Verified', { exact: true })).toBeVisible();
  }
  await verify(page);
  await page.getByRole('link', { name: 'Disable connection', exact: true }).click();
  await page.getByLabel('Reason', { exact: true }).fill('Verify that the staged broker is withdrawn.');
  await page.getByRole('button', { name: 'Disable Platfolio sign-in' }).click();
  await expect(page.getByText('Disabled', { exact: true })).toBeVisible();
  const visitor = await browser.newPage({ baseURL: origin });
  try {
    await visitor.goto('/sign-in');
    await expect(visitor.getByRole('link', { name: 'Continue with Platfolio', exact: true })).toHaveCount(0);
    await expect(visitor.getByRole('link', { name: 'Use your Teamseed account', exact: true })).toBeVisible();
    await visitor.goto('/sign-in?provider=platfolio&continue=%2Fwork%2Fknowledge');
    await expect(visitor.getByRole('heading', { name: 'Platfolio sign-in is unavailable' })).toBeVisible();
    const recovery = visitor.getByRole('link', { name: 'Get help with account access' });
    await expect(recovery).toHaveAttribute('href', '/sign-in/recovery?continue=%2Fwork%2Fknowledge&linked=1');
    await recovery.click();
    await expect(visitor.getByRole('heading', { name: 'Recover sign-in', exact: true })).toBeVisible();
    await expect(visitor.getByRole('link', { name: 'Reset Teamseed password' })).toHaveAttribute('href',
      '/sign-in?provider=teamseed&continue=%2Fwork%2Fknowledge');
  } finally {
    await visitor.close();
    await page.getByRole('link', { name: 'Account for Alex Operator' }).click();
    await page.getByRole('button', { name: 'Sign out' }).click();
    await signIn(page, '/work/admin/identity', 'operator');
    await verify(page);
  }
});
