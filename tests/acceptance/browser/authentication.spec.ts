import { expect, test, type APIRequestContext } from '@playwright/test';

async function messageArrives(request: APIRequestContext, email: string, subject: RegExp, issuedAt: number) {
  const mail = process.env.TEAMSEED_ACCEPTANCE_MAIL ?? 'http://127.0.0.1:18084';
  await expect.poll(async () => {
    const response = await request.get(`${mail}/api/v1/messages`);
    if (!response.ok()) return false;
    const payload = await response.json();
    return payload.messages?.some((message: { Created: string; Subject: string; To: { Address: string }[] }) =>
      Date.parse(message.Created) >= issuedAt - 1000 && subject.test(message.Subject) && message.To.some((item) => item.Address === email)) ?? false;
  }).toBe(true);
}

test('a customer or supplier returns through the local Platfolio broker', async ({ page, isMobile }) => {
  await page.goto('/sign-in?continue=%2Fwork%2Fknowledge');
  await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
  await expect(page.locator('astro-island').filter({ has: page.getByRole('link', { name: 'Continue with Platfolio', exact: true }) })).not.toHaveAttribute('ssr', '');
  const saved = page.waitForResponse((response) => response.url().endsWith('/api/v1/account/continuations') && response.request().method() === 'POST');
  await page.getByRole('link', { name: 'Continue with Platfolio', exact: true }).click();
  expect((await saved).status()).toBe(201);
  await expect(page).toHaveURL(/\/realms\/platfolio-local\//);
  await page.getByLabel('Username or email').fill(isMobile ? 'customer-delegate' : 'supplier-delegate');
  await page.getByLabel('Password', { exact: true }).fill('local-platfolio-fixture');
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page).toHaveURL(/\/work\/knowledge$/);
  await page.goto('/');
  await expect(page).toHaveURL(/\/work$/);
  await expect(page.getByText(isMobile ? 'Welcome, Casey Customer.' : 'Welcome, Sam Supplier.')).toBeVisible();
});

test('password recovery proceeds through the provider and reaches the local mailbox', async ({ page, request }) => {
  await page.goto('/sign-in/recovery');
  await page.getByRole('link', { name: 'Recover Fractal Synapse sign-in' }).click();
  await page.getByRole('link', { name: /Forgot.*password/i }).click();
  await page.getByLabel(/Username or email/).fill('employee-author');
  const issuedAt = Date.now();
  await page.getByRole('button', { name: /Submit|Send/i }).click();
  await expect(page.getByText(/you should receive an email/i)).toBeVisible();
  await messageArrives(request, 'employee-author@example.invalid', /reset password/i, issuedAt);
});

test('Keycloak requires verified email and sends instructions before creating a Teamseed session', async ({ page, request }) => {
  await page.goto('/sign-in');
  await page.getByRole('link', { name: 'Continue with Fractal Synapse' }).click();
  await expect(page.locator('link[href$="teamseed.css"]')).toHaveCount(1);
  await page.getByLabel(/Username or email/).fill('verify-fixture');
  await page.getByLabel('Password', { exact: true }).fill('incorrect-local-fixture');
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page.getByText(/invalid username or password/i)).toBeVisible();
  await page.getByLabel('Password', { exact: true }).fill('local-verification-fixture');
  const issuedAt = Date.now();
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page.getByText(/an email with instructions to verify/i)).toBeVisible();
  await messageArrives(request, 'verify-fixture@example.invalid', /verify email/i, issuedAt);
  expect((await page.context().cookies()).some(({ name }) => name === 'teamseed_session')).toBe(false);
});
