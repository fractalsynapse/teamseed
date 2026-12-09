import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { delimiter } from 'node:path';
import { chromium, expect } from '@playwright/test';
import { completeNeutralSignIn, enterNeutralProvider, provisionNeutralOperator } from '../acceptance/neutral-fixture.ts';
import { signIn, submitProvider } from '../acceptance/browser/sign-in.ts';
import { readReference } from './catalog.mjs';
import { sql } from './db.mjs';
import { compareImages } from './images.mjs';
import { withProfileNames } from './profile-names.ts';
import { stableImage } from './scenarios/screen.mjs';
import { artifacts, visualEnvironment } from './session.mjs';

const { origin, project } = visualEnvironment();
const settings = '/work/admin/organization';
const referenceRoot = 'docs/branding-split-mockups';
const evidence = artifacts('captures/branding-split/');
const views = [{ width: 1440, height: 900, suffix: '' }, { width: 390, height: 844, suffix: '-mobile' }];
const profile = process.argv[2];
assert.ok(['fractal', 'riverbend'].includes(profile), 'Pass fractal or riverbend.');
await mkdir(evidence, { recursive: true });
const browser = await chromium.launch();
const captures = [];
const pageFor = ({ width, height }) => browser.newPage({
  viewport: { width, height }, baseURL: origin, deviceScaleFactor: 1, locale: 'en-US', timezoneId: 'America/New_York',
});

async function capture(page, name, view, role, action, fixture) {
  const state = name + view.suffix;
  const reference = `${referenceRoot}/${state}.png`;
  const metadata = await readReference(reference).catch(error => {
    if (name !== 'admin-connection-local' || error.code !== 'ENOENT') throw error;
  });
  await page.evaluate(() => document.fonts.ready);
  await page.locator('img').evaluateAll(images => Promise.all(images.map(image => image.decode())));
  const actual = new URL(state + '.png', evidence).pathname;
  const diff = new URL(state + '-diff.png', evidence).pathname;
  await writeFile(actual, await stableImage(page, true));
  const comparison = metadata ? await compareImages(reference, actual, diff) : { matches: false, missingReference: true };
  captures.push({ state, fixture, role, action, path: new URL(page.url()).pathname, viewport: page.viewportSize(),
    reference, referenceDigest: metadata?.digest, actual, diff: metadata && !comparison.matches ? diff : undefined, comparison,
    renderer: { channel: 'chromium headless shell', version: browser.version() } });
  console.log(state + ': ' + (metadata ? comparison.changed + ' pixels differ' : 'no approved reference'));
}

async function fractal() {
  const operators = [];
  try {
    for (const view of views) {
      const page = await pageFor(view);
      await signIn(page, origin + 'work/admin/organization?tab=sign-in', 'operator');
      await expect(page.getByRole('heading', { name: 'Sign-in preview' })).toBeVisible();
      await expect(page.getByLabel('Sign-in heading')).toHaveValue('Sign in to Teamseed');
      await expect(page.getByRole('button', { name: 'Move down' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Edit connection' })).toBeVisible();
      await capture(page, 'admin-sign-in', view, 'identity administrator', 'Open Sign-in options', 'Fractal Synapse with verified Platfolio');
      operators.push({ page, view });
    }
    for (const { page, view } of operators) {
      await page.getByRole('link', { name: 'Edit connection' }).click();
      await expect(page.getByRole('heading', { name: 'Current connection' })).toBeVisible();
      await expect(page.getByText('No editable HTTPS settings are provisioned', { exact: false })).toBeVisible();
      await capture(page, 'admin-connection-local', view, 'identity administrator', 'Open the loopback broker',
        'Fractal Synapse with the local HTTP broker');
    }
    for (const view of views) {
      const page = await pageFor(view);
      await page.goto('/sign-in?continue=%2Fwork%2Faccount');
      await page.getByRole('link', { name: 'Use your Teamseed account' }).click();
      await expect(page.locator('[data-cooperative-brand] .cooperative-image.wordmark')).toBeVisible();
      await expect(page.getByRole('link', { name: 'Forgot password?' })).toBeVisible();
      await capture(page, 'provider', view, 'visitor', 'Open the bundled login', 'Fractal Synapse native Keycloak');
      const password = page.getByLabel('Password', { exact: true });
      const visibility = page.getByRole('button', { name: /show password|^show$/i });
      await visibility.click();
      await expect(password).toHaveAttribute('type', 'text');
      await page.getByRole('button', { name: /hide password|^hide$/i }).click();
      await expect(password).toHaveAttribute('type', 'password');
      await submitProvider(page, 'employee');
      await expect(page).toHaveURL(origin + 'work/account');
      await page.close();
    }
    await provisionedConnection(operators);
  } finally { await Promise.all(operators.map(({ page }) => page.close())); }
}

async function provisionedConnection(operators) {
  const override = new URL('provisioned-broker.compose.json', evidence).pathname;
  const compose = process.env.COMPOSE_FILE.split(delimiter).flatMap(file => ['-f', file]);
  const issuer = new URL('/realms/platfolio-local', process.env.TEAMSEED_ACCEPTANCE_ISSUER);
  issuer.protocol = 'https:';
  const provisioned = { issuer: issuer.href, clientId: 'teamseed-broker', credentialRef: 'platfolio_broker_secret', label: 'Platfolio' };
  const registry = JSON.stringify({ platfolio: provisioned });
  await writeFile(override, JSON.stringify({ services: { app: { environment: { TEAMSEED_OIDC_BROKERS: registry } } } }));
  const configure = (extra = []) => execFileSync('docker',
    ['compose', '-p', project, ...compose, ...extra, 'up', '--no-deps', '--wait', '--wait-timeout', '90', 'app'],
    { stdio: 'inherit', timeout: 110_000 });
  const endpoints = '/api/v1/admin/identity-connections';
  const original = Buffer.from(sql("SELECT to_jsonb(c) FROM identity_connections c WHERE c.provider = 'platfolio'")).toString('base64');
  assert.ok(original, 'The disposable Fractal Synapse fixture must have one Platfolio connection.');
  try {
    configure(['-f', override]);
    for (const { page, view } of operators) {
      await page.reload();
      await expect(page.getByRole('combobox', { name: 'Approved issuer' })).toHaveValue(issuer.href);
      await expect(page.locator('astro-island').filter({ has: page.getByRole('combobox', { name: 'Approved issuer' }) })).not.toHaveAttribute('ssr', '');
      await expect(page.getByRole('textbox', { name: 'Client ID' })).toHaveValue(provisioned.clientId);
      await expect(page.getByRole('textbox', { name: 'Client ID' })).not.toBeEditable();
      await expect(page.getByRole('combobox', { name: 'Provisioned credential' }).locator('option:checked')).toHaveText('Provisioned broker credential');
      await capture(page, 'admin-connection', view, 'identity administrator', 'Read the provisioned options', 'Fractal Synapse HTTPS editor fixture');
    }
    const { page } = operators[0];
    const before = await (await page.request.get(endpoints)).json();
    const broker = before.items.find(({ provider }) => provider === 'platfolio');
    const path = endpoints + '/' + broker.id;
    const [saved] = await Promise.all([
      page.waitForResponse(response => response.request().method() === 'PUT' && new URL(response.url()).pathname === path),
      page.getByRole('button', { name: 'Save configuration' }).click(),
    ]);
    assert.equal(saved.status(), 200, 'The broker form must save against its displayed revision.');
    await expect(page).toHaveURL(origin + 'work/admin/organization?tab=sign-in&saved=1');
    await expect(page.getByText('Identity connection updated.')).toBeVisible();
    const updated = (await (await page.request.get(endpoints)).json()).items.find(({ id }) => id === broker.id);
    assert.equal(updated.revision, broker.revision + 1);
    assert.equal(updated.state, 'configured');
  } finally {
    sql(`UPDATE identity_connections c SET
      (issuer, client_id, credential_ref, revision, state, checked_at, check_revision, check_succeeded, enabled, changed_by) =
      (b.issuer, b.client_id, b.credential_ref, b.revision, b.state, b.checked_at, b.check_revision, b.check_succeeded, b.enabled, b.changed_by)
      FROM json_populate_record(NULL::identity_connections, convert_from(decode('${original}', 'base64'), 'UTF8')::json) b
      WHERE c.id = b.id AND c.workspace_id = b.workspace_id`);
    configure();
  }
}

async function riverbend() {
  const operator = await provisionNeutralOperator();
  const [logo, wordmark] = await Promise.all(['logo', 'wordmark'].map(slot =>
    readFile(new URL(`../fixtures/branding/riverbend-${slot}.png`, import.meta.url))));
  const authenticated = [];
  try {
    for (const view of views) {
      const page = await pageFor(view);
      await page.goto('/sign-in');
      await expect(page.getByRole('banner').getByText('Riverbend Cooperative')).toBeVisible();
      await expect(page.getByRole('link', { name: 'Public library' })).toHaveAttribute('href', origin + 'record');
      await expect(page.getByRole('link', { name: /Continue with Platfolio/ })).toHaveCount(0);
      await capture(page, 'sign-in-default', view, 'visitor', 'Open the built-in sign-in', 'Riverbend with default branding');
      await page.goto(settings + '?tab=branding');
      await enterNeutralProvider(page);
      await completeNeutralSignIn(page, operator);
      await expect(page).toHaveURL(origin + 'work/admin/organization?tab=branding');
      await expect(page.getByText('Favicon: Uses the default icon')).toBeVisible();
      await capture(page, 'admin-default', view, 'organization administrator', 'Open Branding without images', 'Riverbend with default branding');
      authenticated.push({ page, view });
    }
    const select = (page, slot, buffer) => page.getByLabel('Choose ' + slot + ' PNG')
      .setInputFiles({ name: 'riverbend-' + slot + '.png', mimeType: 'image/png', buffer });
    const [setup] = authenticated;
    for (const [slot, bytes] of [['logo', logo], ['wordmark', wordmark]]) {
      await select(setup.page, slot, bytes);
      await setup.page.getByRole('button', { name: 'Save image' }).click();
      await expect(setup.page.getByRole('status')).toHaveText('Image saved.');
    }

    for (const { page, view } of authenticated) {
      await page.reload();
      await select(page, 'logo', logo);
      await expect(page.getByAltText('Selected logo')).toBeVisible();
      await expect(page.getByText('Selected file: riverbend-logo.png')).toBeVisible();
      await expect(page.getByText('Favicon: Uses the logo')).toBeVisible();
      await capture(page, 'admin-custom', view, 'organization administrator', 'Select a logo replacement while keeping both saved images', 'Riverbend with logo and a separate wordmark');
      await page.getByRole('button', { name: 'Cancel' }).click();
      await expect(page.getByAltText('Saved logo')).toBeVisible();
      await page.goto('/work');
      await expect(page.getByRole('heading', { name: 'Home', exact: true })).toBeVisible();
      const brand = page.getByRole('banner').getByRole('link', { name: 'Riverbend Cooperative', exact: true });
      await expect(brand.locator('img')).toHaveCount(2);
      await expect(page.getByRole('link', { name: 'Export', exact: true })).toBeVisible();
      await capture(page, 'workspace', view, 'member with workspace and export authority', 'Return home with the saved brand', 'Riverbend with logo and a separate wordmark');
    }
    await setup.page.goto(settings + '?tab=branding');
    for (const slot of ['wordmark', 'logo']) {
      await setup.page.getByRole('button', { name: 'Remove ' + slot }).click();
      await expect(setup.page.getByRole('status')).toHaveText('Image removed.');
    }
    await expect(setup.page.getByText('Favicon: Uses the default icon')).toBeVisible();
  } finally { await Promise.all(authenticated.map(({ page }) => page.close())); }
}

try {
  if (profile === 'fractal') await withProfileNames({ 'governance-operator': 'Jordan Rivera' }, fractal);
  else await riverbend();
} finally {
  await browser.close();
  await writeFile(new URL('results.json', evidence), JSON.stringify(captures, null, 2) + '\n');
  console.log(new URL('results.json', evidence).pathname);
}
if (!process.argv.includes('--review')) assert.ok(captures.every(({ comparison }) => comparison.matches), 'One or more branding captures differ.');
