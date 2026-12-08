import { expect, test, type APIRequestContext } from '@playwright/test';

async function messageArrives(request: APIRequestContext, email: string, subject: RegExp, issuedAt: number) {
  const mail = process.env.TEAMSEED_ACCEPTANCE_MAIL ?? 'http://127.0.0.1:18084';
  let id: string | undefined;
  await expect.poll(async () => {
    const response = await request.get(`${mail}/api/v1/messages`);
    if (!response.ok()) return false;
    const payload = await response.json();
    id = payload.messages?.find((message: { ID: string; Created: string; Subject: string; To: { Address: string }[] }) =>
      Date.parse(message.Created) >= issuedAt - 1000 && subject.test(message.Subject) && message.To.some((item) => item.Address === email))?.ID;
    return Boolean(id);
  }).toBe(true);
  return `${mail}/api/v1/message/${id}`;
}

test('a customer or supplier returns through the local Platfolio broker', async ({ page, isMobile }) => {
  await page.goto('/sign-in?continue=%2Fwork%2Fknowledge');
  await expect(page.getByRole('heading', { level: 1, name: 'Sign in to Teamseed', exact: true })).toBeVisible();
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
  await expect(page.getByText(isMobile ? 'Casey Customer · Fractal Synapse' : 'Sam Supplier · Fractal Synapse', { exact: true })).toBeVisible();
});

test('password recovery shows native reset, check-email and new-password screens', async ({ page, request }) => {
  const email = 'employee-author@example.invalid';
  await page.goto('/sign-in/recovery');
  await page.getByRole('link', { name: 'Recover a Teamseed account' }).click();
  await expect(page.getByRole('heading', { name: 'Reset your password' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to Teamseed sign-in' })).toHaveAttribute('href', /\/sign-in$/);
  await page.getByRole('textbox', { name: 'Email address', exact: true }).fill(email);
  const issuedAt = Date.now();
  const issuer = new URL(page.url()).origin;
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  await expect(page.getByText('If the address matches a Teamseed account, we’ll send a password reset link.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'try entering your address again' })).toBeVisible();
  const message = await messageArrives(request, email, /reset password/i, issuedAt);
  const { Text } = await (await request.get(message)).json() as { Text: string };
  const resetLink = Text.match(/https?:\/\/[^\s<>]+\/login-actions\/action-token\?[^\s<>]+/)?.[0];
  expect(Boolean(resetLink), 'the reset message supplies a native action link').toBe(true);
  const reset = new URL(resetLink!);
  expect(reset.origin).toBe(issuer);
  await page.goto(reset.href);
  await expect(page.getByRole('heading', { name: 'Choose a new password' })).toBeVisible();
  await expect(page.getByLabel('New password', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Confirm new password', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save password' })).toBeVisible();
  const password = page.locator('#password-new');
  await page.getByRole('button', { name: 'Show password' }).first().click();
  await expect(password).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Hide password' }).click();
  await expect(password).toHaveAttribute('type', 'password');
  expect((await page.context().cookies()).some(({ name }) => name === 'teamseed_session')).toBe(false);
});

test('an expired sign-in offers linked-account support and keeps the original recovery destination', async ({ page }) => {
  await page.goto('/sign-in?issue=expired&continue=%2Fwork%2Fknowledge');
  await expect(page.getByRole('status')).toContainText('Your sign-in link expired.');
  await page.getByRole('link', { name: 'Trouble signing in?' }).click();
  await page.getByRole('link', { name: 'Recover a linked account' }).click();
  await expect(page.getByRole('heading', { name: 'Recover access to a linked account' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Contact Fractal Synapse' })).toHaveAttribute('href', '/get-involved?topic=account_access#contact');
  await page.getByRole('link', { name: 'Reset a password instead' }).click();
  await expect(page.getByRole('link', { name: 'Recover a Teamseed account' })).toHaveAttribute('href', '/sign-in?provider=teamseed&continue=%2Fwork%2Fknowledge');
});

test('Keycloak requires verified email and sends instructions before creating a Teamseed session', async ({ page, request }) => {
  await page.goto('/sign-in');
  await page.getByRole('link', { name: 'Use your Teamseed account' }).click();
  await expect(page.locator('link[href$="teamseed.css"]')).toHaveCount(1);
  await page.getByLabel(/Username or email/).fill('verify-fixture');
  await page.getByLabel('Password', { exact: true }).fill('incorrect-local-fixture');
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page.getByText('The username or password was incorrect.')).toBeVisible();
  await page.getByLabel('Password', { exact: true }).fill('local-verification-fixture');
  const issuedAt = Date.now();
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page.getByText(/an email with instructions to verify/i)).toBeVisible();
  await messageArrives(request, 'verify-fixture@example.invalid', /verify email/i, issuedAt);
  expect((await page.context().cookies()).some(({ name }) => name === 'teamseed_session')).toBe(false);
});
