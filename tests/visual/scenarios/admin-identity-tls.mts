import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { delimiter } from 'node:path';
import { chromium, devices, expect } from '@playwright/test';
import { signIn } from '../../acceptance/browser/sign-in.ts';
import { readBrokers } from '../../../packages/runtime/src/broker-config.ts';
import { artifacts, visualEnvironment } from '../session.mts';
import { readReference } from '../catalog.mts';
import { compareImages } from '../images.mts';
import { showThreeUnread } from '../notice-count-fixture.mts';
import { withProfileNames } from '../profile-names.ts';
import { paintWorkspaceAtReferenceWidths } from './screen.mts';

const { project, origin: baseURL } = visualEnvironment();
const issuer = new URL('/realms/platfolio-local', process.env.TEAMSEED_ACCEPTANCE_ISSUER);
issuer.protocol = 'https:';
const output = artifacts('captures/admin-identity/provisioned/');
const override = artifacts('https-issuer.override.yaml');
const path = '/work/admin/identity?view=edit';
const endpoints = '/api/v1/admin/identity-connections';
const baseFiles = process.env.COMPOSE_FILE.split(delimiter).flatMap(file => ['-f', file]);
const brokerConfig = execFileSync('docker', ['compose', '-p', project, ...baseFiles,
  'exec', '-T', 'app', 'printenv', 'TEAMSEED_OIDC_BROKERS'], { encoding: 'utf8' });
const brokers = readBrokers(brokerConfig);
expect(brokers.platfolio).toBeDefined();
await mkdir(output, { recursive: true });

function configure(files = []) {
  execFileSync('docker', ['compose', '-p', project, ...baseFiles, ...files, 'up', '--wait', '--wait-timeout', '90', 'app'],
    { stdio: 'inherit', timeout: 110_000 });
}

async function verifySave(page) {
  const { items: [broker] } = await (await page.request.get(endpoints)).json();
  const operation = endpoints + '/' + broker.id;
  const { items: [approved] } = await (await page.request.get(operation + '/options')).json();
  const pending = page.waitForResponse(response => response.request().method() === 'PUT' && new URL(response.url()).pathname === operation);
  await page.getByRole('button', { name: 'Save configuration' }).click();
  const response = await pending;
  expect(response.status(), response.ok() ? undefined : await response.text()).toBe(200);
  expect(response.request().postDataJSON()).toMatchObject({ issuer: approved.issuer, clientId: approved.clientId,
    credentialRef: approved.credentialRef, expectedRevision: broker.revision });
  await expect(page.getByRole('status').filter({ hasText: 'Identity connection updated.' })).toBeVisible();
  const { items: [saved] } = await (await page.request.get(endpoints)).json();
  expect(saved).toMatchObject({ id: broker.id, issuer: issuer.href, clientId: approved.clientId,
    revision: broker.revision + 1, state: 'configured', checkedAt: null });
}

showThreeUnread('governance-operator', 'doc_cooperative_voting_policy', 'ver_cooperative_voting_policy_1');
await withProfileNames({ 'governance-operator': 'Jordan Rivera' }, async () => {
  const browser = await chromium.launch({ channel: 'chromium', args: ['--hide-scrollbars', '--disable-gpu', '--disable-partial-raster'] });
  const rows = [];
  const views = [];
  let configured = false;
  try {
    const { defaultBrowserType, ...device } = devices['Desktop Chrome'];
    for (const profile of ['desktop', 'mobile']) {
      const mockup = 'docs/mockups/work/admin/identity/edit-connection' + (profile === 'mobile' ? '-mobile.png' : '.png');
      const { width, height, digest } = await readReference(mockup);
      const viewport = { width, height };
      const page = await browser.newPage({ ...device, viewport, baseURL, locale: 'en-US', timezoneId: 'America/New_York', deviceScaleFactor: 1 });
      await signIn(page, '/work/account', 'operator');
      views.push({ profile, page, viewport, mockup, digest });
    }
    await writeFile(override, JSON.stringify({ services: { app: { environment: {
      TEAMSEED_OIDC_BROKERS: JSON.stringify({ ...brokers, platfolio: { ...brokers.platfolio, issuer: issuer.href } }),
    } } } }));
    configured = true;
    configure(['-f', override.pathname]);
    for (const { profile, page, viewport, mockup, digest } of views) {
      expect((await page.goto(path))?.status()).toBe(200);
      await expect(page.getByRole('combobox', { name: 'Approved issuer' })).toHaveValue(issuer.href);
      await expect(page.getByRole('textbox', { name: 'Client ID' })).not.toBeEditable();
      await expect(page.getByRole('combobox', { name: 'Provisioned credential' }).locator('option:checked')).toHaveText('Provisioned broker credential');
      await expect(page.getByRole('button', { name: 'Save configuration' })).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await paintWorkspaceAtReferenceWidths(page);
      const actual = new URL(profile + '.png', output).pathname;
      const diff = new URL(profile + '-diff.png', output).pathname;
      await page.screenshot({ path: actual, animations: 'disabled', caret: 'hide', scale: 'css', fullPage: true });
      const comparison = await compareImages(mockup, actual, diff);
      rows.push({ state: 'edit-connection', role: 'operator', mockup, referenceDigest: digest, viewport,
        path, actual, diff: comparison.matches ? undefined : diff, comparison, fixture: 'provisioned HTTPS issuer',
        renderer: { channel: 'chromium', version: browser.version(), partialRaster: false },
        scenario: 'Sign in locally, provision the audit application, and verify the listed issuer, client, and credential reference.' });
    }
    await verifySave(views[0].page);
  } finally {
    await browser.close();
    await writeFile(new URL('results.json', output), JSON.stringify(rows, null, 2) + '\n');
    if (configured) configure();
  }
});
