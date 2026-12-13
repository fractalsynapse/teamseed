import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { credentials, signIn, submitProvider, submitProviderPassword } from './sign-in.ts';

const path = '/work/account?profile=1';
const profile = '/api/v1/account/sign-in-details';
const changes = '/api/v1/account/sign-in-changes';
const originalEmail = 'employee-author@example.invalid';
const project = process.env.TEAMSEED_ACCEPTANCE_PROJECT;

test.use({ trace: 'off' });

type Mail = { ID: string; Subject: string; Created: string; To: { Address: string }[] };

async function matchingMail(request: APIRequestContext, email: string, subject: string, after: number) {
  const response = await request.get(`${process.env.TEAMSEED_ACCEPTANCE_MAIL}/api/v1/messages`);
  const { messages } = await response.json() as { messages: Mail[] };
  return messages.find(item => item.Subject === subject && Date.parse(item.Created) >= after && item.To.some(({ Address }) => Address === email));
}

async function codeReceived(request: APIRequestContext, email: string, after: number) {
  let id: string | undefined;
  await expect.poll(async () => {
    id = (await matchingMail(request, email, 'Teamseed new address verification code', after))?.ID;
    return Boolean(id);
  }).toBe(true);
  const message = await (await request.get(`${process.env.TEAMSEED_ACCEPTANCE_MAIL}/api/v1/message/${id}`)).json() as { Text: string };
  const match = message.Text.match(/verification code is (\d{8})/);
  if (!match) throw new Error('The email did not contain a verification code.');
  return match[1];
}

async function sessionCookie(page: Page) {
  const cookie = (await page.context().cookies(page.url())).find(({ name }) => name === 'teamseed_session');
  if (!cookie) throw new Error('Expected a Teamseed browser session.');
  return cookie.value;
}

async function verifyStaleSignIn(page: Page) {
  const previous = await sessionCookie(page);
  const digest = createHash('sha256').update(previous).digest('hex');
  execFileSync('docker', ['compose', '-p', project!, 'exec', '-T', 'postgres', 'psql', '-U', 'postgres', '-d', 'teamseed', '-v', 'ON_ERROR_STOP=1', '-c',
    `UPDATE browser_sessions SET authenticated_at = NULL WHERE identifier_digest = '${digest}'`], { stdio: 'pipe' });
  await page.reload();
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByRole('heading', { name: 'Verify your sign-in' })).toBeVisible();
  await page.getByRole('button', { name: 'Verify sign-in' }).click();
  await page.getByRole('button', { name: 'Restart login' }).click();
  await submitProvider(page, 'operator');
  await expect(page.getByRole('alert')).toContainText('We couldn’t verify this sign-in.');
  expect((await sessionCookie(page)) === previous).toBe(true);
  await page.getByRole('button', { name: 'Verify sign-in' }).click();
  const restart = page.getByRole('button', { name: 'Restart login' });
  const username = page.getByLabel('Username or email');
  await expect(restart.or(username)).toBeVisible();
  if (await restart.isVisible()) {
    if (await page.getByRole('textbox').first().inputValue() === 'employee-author') await submitProviderPassword(page, 'employee');
    else {
      await restart.click();
      await submitProvider(page, 'employee');
    }
  } else await submitProvider(page, 'employee');
  await expect(page.getByRole('heading', { name: 'Change password', exact: true })).toBeVisible();
  expect((await sessionCookie(page)) !== previous).toBe(true);
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
}

test('a member changes their username, verified email and password entirely in Teamseed', async ({ page, browser, request, isMobile }) => {
  test.skip(isMobile || !project?.startsWith('teamseed-audit-'), 'Use the disposable desktop fixture for credential writes.');
  test.setTimeout(100_000);
  const { identityAdmin } = await import('../../visual/scenarios/provider-fixture.mts');
  const users = '/admin/realms/teamseed/users';
  const { username: originalUsername, password: originalPassword } = credentials.employee;
  const fixture = await identityAdmin(`${users}?exact=true&username=${encodeURIComponent(originalUsername)}`);
  expect(fixture.status).toBe(200);
  const accounts = await fixture.json() as { id: string; email: string; emailVerified: boolean }[];
  expect(accounts).toHaveLength(1);
  const [original] = accounts;
  await signIn(page, '/work/account', 'employee');
  const base = new URL(page.url()).origin;
  const getSession = async (target: Page) => (await target.request.get('/api/v1/me')).json();
  const before = await getSession(page);
  const username = `morgan-${crypto.randomUUID().slice(0, 8)}`;
  const email = `${username}@example.invalid`;
  const password = `${crypto.randomUUID()}Aa!`;
  const csrf = await page.locator('input[name=csrf]').inputValue();
  const otherBrowser = await browser.newContext({ baseURL: base });
  try {
    const other = await otherBrowser.newPage();
    await signIn(other, '/work/account', 'employee');
    const otherCsrf = await other.locator('input[name=csrf]').inputValue();
    await page.getByRole('link', { name: 'Manage sign-in details' }).click();
    await expect(page).toHaveURL(base + path);
    await expect(page.getByRole('heading', { name: 'Sign-in details', exact: true })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Account' }).getByRole('link')).toHaveCount(4);
    await verifyStaleSignIn(page);
    expect(await page.locator('input[name=csrf]').inputValue() !== csrf).toBe(true);

    await page.getByRole('button', { name: 'Change username' }).click();
    await page.getByLabel('New username').fill(username);
    const usernameResponse = page.waitForResponse(response => response.url().endsWith(profile) && response.request().method() === 'PATCH');
    await page.getByRole('button', { name: 'Save username' }).click();
    const savedUsername = await usernameResponse;
    expect(savedUsername.status()).toBe(200);
    expect(savedUsername.headers()['cache-control']).toBe('private, no-store');
    await expect(page.getByRole('status')).toContainText('Username updated.');
    await expect(page.getByText(username, { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Change email' }).click();
    await page.getByLabel('New email address').fill(email);
    const pending = page.waitForResponse(response => response.url().endsWith(changes) && response.request().method() === 'POST');
    const after = Math.floor(Date.now() / 1000) * 1000;
    await page.getByRole('button', { name: 'Send verification code', exact: true }).click();
    const sent = await pending;
    expect(sent.status()).toBe(201);
    const { id } = await sent.json() as { id: string };
    execFileSync('docker', ['compose', '-p', project!, 'up', '-d', '--no-deps', '--force-recreate', 'mail'], { stdio: 'pipe' });
    await expect.poll(async () => {
      const inbox = await request.get(`${process.env.TEAMSEED_ACCEPTANCE_MAIL}/api/v1/messages`).catch(() => undefined);
      return inbox?.ok() ?? false;
    }).toBe(true);
    const code = await codeReceived(request, email, after);
    expect(await matchingMail(request, originalEmail, 'Teamseed sign-in change verification code', after)).toBeUndefined();
    expect((await (await page.request.get(profile)).json()).email).toBe(originalEmail);
    const foreign = await other.request.post(`${changes}/${id}/confirm`, {
      headers: { 'X-CSRF-Token': otherCsrf, 'Idempotency-Key': crypto.randomUUID() }, data: { kind: 'email', code },
    });
    expect(foreign.status()).toBe(404);
    await page.getByLabel('Verification code').fill(code);
    await page.getByRole('button', { name: 'Verify and save' }).click();
    await expect(page.getByRole('status')).toContainText('Email updated.');
    await expect.poll(async () => Boolean(await matchingMail(request, originalEmail, 'Your Teamseed email address changed', after))).toBe(true);
    const savedEmail = await (await page.request.get(profile)).json();
    expect(savedEmail.email).toBe(email);
    expect(savedEmail.emailVerified).toBe(true);

    await page.getByRole('button', { name: 'Change password' }).click();
    await page.getByLabel('New password', { exact: true }).fill(password);
    await expect(page.getByText('Strong', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Show password' }).click();
    await expect(page.getByLabel('New password', { exact: true })).toHaveAttribute('type', 'text');
    await page.getByRole('button', { name: 'Hide password' }).click();
    await page.getByLabel('Confirm new password').fill('different-disposable-password');
    await page.getByRole('button', { name: 'Save password' }).click();
    await expect(page.getByRole('alert')).toHaveText('The passwords don’t match.');
    await page.getByLabel('Confirm new password').fill(password);
    await page.getByRole('button', { name: 'Save password' }).click();
    await expect(page.getByRole('status')).toContainText('Password updated.');
    await expect(page).toHaveURL(base + path);
    expect((await getSession(page)).sessionIdentityId).toBe(before.sessionIdentityId);

    const fresh = await browser.newContext({ baseURL: base });
    try {
      const next = await fresh.newPage();
      await next.goto('/work/account');
      await next.getByRole('link', { name: /^Use your (Teamseed|cooperative) account$/ }).click();
      await next.getByLabel('Username or email').fill(username);
      await next.getByLabel('Password', { exact: true }).fill(password);
      await next.getByRole('button', { name: 'Sign In' }).click();
      await expect(next).toHaveURL(`${base}/work/account`);
      const account = await getSession(next);
      expect(account.sessionIdentityId).toBe(before.sessionIdentityId);
      expect(account.participantId).toBe(before.participantId);
      expect(account.memberships).toEqual(before.memberships);
    } finally { await fresh.close(); }
  } finally {
    try {
      const account = `${users}/${original.id}`;
      const restoredProfile = await identityAdmin(account, { method: 'PUT', body: JSON.stringify({
        username: originalUsername, email: original.email, emailVerified: original.emailVerified,
      }) });
      const restoredPassword = await identityAdmin(`${account}/reset-password`, { method: 'PUT', body: JSON.stringify({
        type: 'password', value: originalPassword, temporary: false,
      }) });
      expect(restoredProfile.status).toBe(204);
      expect(restoredPassword.status).toBe(204);
    } finally {
      await otherBrowser.close();
    }
  }
});

test('bundled sign-in settings require an active verified browser identity and CSRF proof', async ({ page, request }) => {
  expect((await request.get(profile)).status()).toBe(401);
  await signIn(page, '/work/account', 'customer');
  await expect(page.getByRole('link', { name: 'Manage sign-in details' })).toHaveCount(0);
  const identity = await page.request.get(profile);
  expect(identity.status()).toBe(404);
  expect(identity.headers()['cache-control']).toBe('private, no-store');
  const rejected = await page.request.patch(profile, { headers: { 'Idempotency-Key': crypto.randomUUID() }, data: { kind: 'username', username: 'irrelevant' } });
  expect(rejected.status()).toBe(400);
  await page.goto(path);
  await expect(page).toHaveURL(/\/work\/account$/);
});
