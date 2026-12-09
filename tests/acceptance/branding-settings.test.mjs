import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { chromium, expect } from '@playwright/test';
import { signIn } from './browser/sign-in.ts';

const origin = process.env.TEAMSEED_ACCEPTANCE_ORIGIN;
const settings = '/work/admin/organization';
const profile = '/api/v1/public/workspace';

test('an operator uploads a logo, edits sign-in copy, and restores the favicon fallback', { skip: !origin }, async () => {
  const browser = await chromium.launch();
  try {
    const operator = await browser.newPage();
    await signIn(operator, origin + settings, 'operator');
    await operator.getByRole('link', { name: 'Branding', exact: true }).click();
    const image = await readFile(new URL('../../packages/ui/src/assets/teamseed-logo.png', import.meta.url));
    await operator.getByLabel('Choose logo PNG').setInputFiles({ name: 'cooperative-logo.png', mimeType: 'image/png', buffer: image });
    const [save] = await Promise.all([
      operator.waitForResponse(response => response.request().method() === 'PUT' && response.url().includes('/branding/logo')),
      operator.getByRole('button', { name: 'Save image' }).click(),
    ]);
    assert.equal(save.status(), 200, await save.text());
    await expect(operator.getByRole('status')).toContainText('Image saved');
    const { profile: saved, revision } = await save.json();
    assert.match(saved.branding.logoPath, /\/logo\/[0-9a-f]{64}$/);
    const logo = await fetch(origin + saved.branding.logoPath);
    assert.equal(logo.status, 200);
    assert.equal(logo.headers.get('content-type'), 'image/png');
    assert.equal(logo.headers.get('cache-control'), 'public, max-age=31536000, immutable');
    const savedFile = new Uint8Array(await logo.arrayBuffer());
    assert.ok(savedFile.length > 0);
    assert.equal((await fetch(origin + saved.branding.logoPath.replace(/[0-9a-f]{64}$/, '0'.repeat(64)))).status, 404);
    const retry = save.request();
    const authHeaders = await retry.allHeaders();
    const replay = await operator.request.put(save.url(), {
      data: image, headers: Object.fromEntries(['content-type', 'idempotency-key', 'x-csrf-token'].map(name => [name, authHeaders[name]])),
    });
    assert.equal(replay.status(), 200);
    assert.deepEqual(await replay.json(), await save.json());

    const visitor = await browser.newPage();
    await visitor.goto(origin + '/sign-in');
    await expect(visitor.locator('link[rel=icon]')).toHaveAttribute('href', origin + saved.branding.logoPath);
    const anonymous = await visitor.request.delete(origin + '/api/v1/admin/organization/branding/logo?expectedRevision=' + revision);
    assert.equal(anonymous.status(), 401);
    const invalid = await operator.request.put(origin + '/api/v1/admin/organization/branding/logo?expectedRevision=' + revision, {
      data: Buffer.from('bad png'), headers: { 'Content-Type': 'image/png', 'Idempotency-Key': 'brand-invalid-image', 'X-CSRF-Token': authHeaders['x-csrf-token'] },
    });
    assert.equal(invalid.status(), 422);
    const present = await (await visitor.request.get(origin + profile)).json();
    assert.equal(present.branding.logoPath, saved.branding.logoPath);

    await operator.getByRole('link', { name: 'Sign-in options' }).click();
    const headingInput = operator.getByLabel('Sign-in heading');
    const originalHeading = await headingInput.inputValue();
    await headingInput.fill('Sign in to the cooperative');
    await operator.getByRole('button', { name: 'Save sign-in options' }).click();
    await expect(operator.getByRole('status')).toContainText('Sign-in options saved');
    await visitor.reload();
    await expect(visitor.getByRole('heading', { name: 'Sign in to the cooperative', exact: true })).toBeVisible();
    await expect(visitor.getByRole('link', { name: 'Continue with Platfolio' })).toBeVisible();
    await expect(visitor.getByRole('link', { name: 'Use your Teamseed account' })).toBeVisible();
    await visitor.getByRole('link', { name: 'Use your Teamseed account' }).click();
    await expect(visitor.locator('[data-cooperative-brand] .cooperative-image.logo')).toBeVisible();

    await headingInput.fill(originalHeading);
    const [restored] = await Promise.all([
      operator.waitForResponse(response => response.request().method() === 'PUT' && response.url().includes('/sign-in')),
      operator.getByRole('button', { name: 'Save sign-in options' }).click(),
    ]);
    assert.equal(restored.status(), 200, await restored.text());

    await operator.getByRole('link', { name: 'Branding', exact: true }).click();
    await operator.getByLabel('Choose favicon PNG').setInputFiles({ name: 'favicon.png', mimeType: 'image/png', buffer: image });
    const [faviconSave] = await Promise.all([
      operator.waitForResponse(response => response.request().method() === 'PUT' && response.url().includes('/branding/favicon')),
      operator.getByRole('button', { name: 'Save image' }).click(),
    ]);
    assert.equal(faviconSave.status(), 200, await faviconSave.text());
    const { profile: favicon } = await faviconSave.json();
    await visitor.goto(origin + '/sign-in');
    await expect(visitor.locator('link[rel=icon]')).toHaveAttribute('href', origin + favicon.branding.faviconPath);
    await operator.getByRole('button', { name: 'Remove favicon' }).click();
    await expect(operator.getByRole('status')).toContainText('Image removed');
    await visitor.reload();
    await expect(visitor.locator('link[rel=icon]')).toHaveAttribute('href', origin + saved.branding.logoPath);
    await operator.getByRole('button', { name: 'Remove logo' }).click();
    await expect(operator.getByRole('status')).toContainText('Image removed');
    assert.equal((await fetch(origin + saved.branding.logoPath)).status, 404);
  } finally {
    await browser.close();
  }
});
