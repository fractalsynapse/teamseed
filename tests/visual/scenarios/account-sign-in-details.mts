import { expect, type Page } from '@playwright/test';
import { verify } from './screen.mts';

const folder = 'docs/mockups/work/account/sign-in-details';
const accountPath = '/work/account';
const focusedPath = `${accountPath}?profile=1`;
const details = '**/api/v1/account/sign-in-details';
const endpoint = '**/api/v1/account/sign-in-changes';
const newEmail = 'morgan.author@example.invalid';
const newUsername = 'morgan-author';
const password = 'unused-sample-form-value';
const code = '12345678';
const challenge = { id: 'credential_visual_fixture', kind: 'email', expiresAt: '2026-12-10T21:10:00Z', resendAfter: '2026-12-10T21:01:00Z' };
const labels = { username: 'Change username', email: 'Change email', password: 'Change password' };

async function openEditor(page: Page, kind: keyof typeof labels) {
  await page.getByRole('button', { name: labels[kind], exact: true }).click();
  await expect(page.getByRole('heading', { name: labels[kind], exact: true })).toBeFocused();
  if (kind === 'username') await page.getByLabel('New username').fill(newUsername);
  if (kind === 'email') await page.getByLabel('New email address').fill(newEmail);
}

async function enterPassword(page: Page, confirmation = password) {
  await openEditor(page, 'password');
  await page.getByLabel('New password', { exact: true }).fill(password);
  await page.getByLabel('Confirm new password').fill(confirmation);
  await expect(page.getByText('Strong', { exact: true })).toBeVisible();
}

async function requestCode(page: Page) {
  await openEditor(page, 'email');
  await page.route(endpoint, async route => {
    expect(route.request().postDataJSON()).toEqual({ kind: 'email', email: newEmail });
    await route.fulfill({ status: 201, json: challenge });
  }, { times: 1 });
  await page.getByRole('button', { name: 'Send verification code', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Verify your new email' })).toBeFocused();
}

async function proveAddress(page: Page, status: number, payload: object) {
  await requestCode(page);
  await page.getByLabel('Verification code').fill(code);
  await page.route(`${endpoint}/${challenge.id}/confirm`, async route => {
    expect(route.request().postDataJSON()).toEqual({ kind: 'email', code });
    await route.fulfill({ status, json: payload });
  }, { times: 1 });
  await page.getByRole('button', { name: 'Verify and save', exact: true }).click();
}

function scenario(state: string, check: (page: Page) => Promise<void>, role = 'employee', path = focusedPath, simplified = false) {
  const file = state === 'overview' ? '' : `${state}-`;
  const prefix = simplified ? `${folder}/simplified` : folder;
  return { state, role, path, mockup: { 1440: `${prefix}/${file}desktop.png`, 390: `${prefix}/${file}mobile.png` },
    async check(page: Page) {
      await check(page);
      expect(new URL(page.url()).pathname).toBe(accountPath);
    },
    async prepareImage(page: Page) {
      await page.mouse.move(1, 1);
      await page.evaluate(() => { (document.activeElement as HTMLElement)?.blur(); window.scrollTo(0, 0); });
    },
  };
}
const revised = (state: string, check: (page: Page) => Promise<void>) => scenario(state, check, 'employee', focusedPath, true);

await verify({ slug: 'account', variant: 'sign-in-details', desktop: [1440, 1026], mobileHeight: 920, partialRaster: false, cases: [
  scenario('overview', async page => {
    await expect(page.getByRole('link', { name: 'Manage sign-in details' })).toHaveAttribute('href', focusedPath);
  }, 'employee', accountPath),
  scenario('settings', async page => {
    await expect(page.getByRole('heading', { name: 'Sign-in details', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Account overview' })).toHaveAttribute('href', accountPath);
  }),
  revised('username', async page => {
    await openEditor(page, 'username');
    await expect(page.getByRole('button', { name: 'Save username' })).toBeEnabled();
  }),
  revised('email', async page => {
    await openEditor(page, 'email');
    await expect(page.getByRole('button', { name: 'Send verification code' })).toBeEnabled();
  }),
  revised('verify-email', requestCode),
  revised('expired-code', async page => {
    await proveAddress(page, 409, { message: 'That code expired. Send a new one to try again.', details: { accountSignInChangeReason: 'code_expired' } });
    await expect(page.getByRole('alert')).toContainText('That code expired.');
    await expect(page.getByRole('button', { name: 'Send new code' })).toBeEnabled();
  }),
  revised('password', async page => {
    await openEditor(page, 'password');
    await expect(page.getByText('Enter a password')).toBeVisible();
  }),
  revised('password-strong', page => enterPassword(page)),
  revised('password-mismatch', async page => {
    await enterPassword(page, 'incorrect-sample');
    await page.getByRole('button', { name: 'Save password' }).click();
    await expect(page.getByRole('alert')).toHaveText('The passwords don’t match.');
  }),
  revised('verify-sign-in', async page => {
    await enterPassword(page);
    await page.route(details, route => route.fulfill({ status: 403,
      json: { message: 'Verify your sign-in to continue.', details: { accountSignInChangeReason: 'reauthentication_required' } },
    }), { times: 1 });
    await page.getByRole('button', { name: 'Save password' }).click();
    await expect(page.getByRole('heading', { name: 'Verify your sign-in' })).toBeFocused();
    await expect(page.getByRole('button', { name: 'Verify sign-in' })).toBeEnabled();
  }),
  scenario('unavailable', async page => {
    await proveAddress(page, 409, { message: 'Sign-in details changed.', details: { accountSignInChangeReason: 'provider_profile_changed' } });
    await page.route(details, route => route.fulfill({ status: 503, json: { code: 'unavailable' } }), { times: 1 });
    await page.getByRole('button', { name: 'Reopen sign-in details' }).click();
    await expect(page.getByRole('heading', { name: 'Sign-in details unavailable' })).toBeFocused();
    await expect(page.getByRole('button', { name: 'Try again' })).toBeEnabled();
  }),
  scenario('uncertain', async page => {
    await enterPassword(page);
    await page.route(details, async route => {
      expect(route.request().method()).toBe('PATCH');
      expect(route.request().postDataJSON()).toEqual({ kind: 'password', newPassword: password });
      await route.fulfill({ status: 503,
        json: { message: 'The write was not confirmed.', details: { accountSignInChangeReason: 'outcome_unconfirmed' } } });
    }, { times: 1 });
    await page.getByRole('button', { name: 'Save password' }).click();
    await expect(page.getByRole('heading', { name: 'Couldn’t confirm the password change' })).toBeFocused();
    await expect(page.getByRole('link', { name: 'Recover access' })).toHaveAttribute('href', '/sign-in/recovery');
  }),
  scenario('saved', async page => {
    await page.route(details, route => route.fulfill({ status: 200,
      json: { username: 'employee-author', email: newEmail, emailVerified: true, reauthenticationRequired: false } }), { times: 1 });
    await proveAddress(page, 200, { kind: 'email', savedAt: '2026-12-10T21:01:00Z' });
    await expect(page.getByRole('status')).toContainText('Email updated.');
    await expect(page.getByText(newEmail, { exact: false })).toBeVisible();
  }),
  scenario('external', async page => {
    await expect(page.getByRole('link', { name: 'Manage sign-in details' })).toHaveCount(0);
  }, 'customer', accountPath),
] });
