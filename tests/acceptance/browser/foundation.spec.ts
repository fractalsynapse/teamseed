import { expect, test } from '@playwright/test';
import { createHash, randomBytes } from 'node:crypto';

test('the generic unavailable page is usable on the assembled server', async ({ page }) => {
  const response = await page.goto('/an-unavailable-record');
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  await expect(page.getByRole('main').getByRole('link', { name: 'Back to homepage' })).toHaveAttribute('href', '/');
  const primary = page.getByRole('navigation', { name: 'Primary' });
  await expect(primary.getByRole('link', { name: 'Governance documents' })).toBeVisible();
  const island = page.locator('astro-island').filter({ has: primary });
  await expect(island).toHaveCount(1);
  await expect(island).not.toHaveAttribute('ssr', '');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
});

test('the local Keycloak realm reaches the configured browser callback', async ({ page, baseURL }) => {
  const issuer = process.env.TEAMSEED_ACCEPTANCE_ISSUER ?? 'http://127.0.0.1:18081/realms/teamseed';
  const redirect = new URL('/auth/oidc/callback', baseURL);
  const authorize = new URL(`${issuer}/protocol/openid-connect/auth`);
  const state = randomBytes(24).toString('base64url');
  authorize.search = new URLSearchParams({
    client_id: 'teamseed-web', response_type: 'code', redirect_uri: redirect.href, scope: 'openid', state,
    code_challenge: createHash('sha256').update(randomBytes(32).toString('base64url')).digest('base64url'),
    code_challenge_method: 'S256',
  }).toString();

  await page.goto(authorize.href);
  await page.getByLabel('Username or email').fill('employee-author');
  await page.getByLabel('Password', { exact: true }).fill('local-employee-fixture');
  const callback = page.waitForRequest((request) => {
    const url = new URL(request.url());
    return url.origin === redirect.origin && url.pathname === redirect.pathname;
  });
  await page.getByRole('button', { name: 'Sign In' }).click();
  const result = new URL((await callback).url());
  expect(result.searchParams.get('state')).toBe(state);
  expect(result.searchParams.has('code')).toBeTruthy();
});
