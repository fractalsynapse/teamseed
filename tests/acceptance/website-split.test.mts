import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { chromium, expect } from '@playwright/test';
import { signIn } from './browser/sign-in.ts';
import { withReferenceTime } from '../visual/reference-time.mts';

const teamseed = process.env.TEAMSEED_ACCEPTANCE_ORIGIN;
const website = process.env.WEBSITE_ORIGIN;
const project = process.env.TEAMSEED_AUDIT_PROJECT;
const originPath = '/record/individual-ownership';
const exactPath = `${originPath}/versions/ver_individual_ownership_1`;
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const run = promisify(execFile);

function stack(...args) {
  assert.match(project ?? '', /^teamseed-audit-\d+$/);
  return run('docker', ['compose', '-p', project, ...args], { timeout: 160_000 });
}

async function verifyBookmarkRedirects() {
  const checkout = resolve(process.env.TEAMSEED_WEBSITE_CHECKOUT ?? '../fractalsynapse-website');
  const { paths } = JSON.parse(await readFile(resolve(checkout, 'packages/contracts/src/teamseed-route-pin.json'), 'utf8'));
  assert.ok(paths.includes('/work'), 'The pin includes the member portal entry.');
  assert.equal(new Set(paths).size, paths.length, 'Each workspace route is pinned once.');
  const exactPaths = paths.map(path => path.replaceAll(/\{[^}]+\}/g, 'Saved_ID-2') + '?tab=argument&literal=a%2Fb');
  const destinations = [...exactPaths.map(path => [path, path]),
    ['/sign-in?provider=platfolio&continue=%2Fwork&ignored=1', '/sign-in?provider=platfolio&continue=%2Fwork'],
    ['/sign-in/recovery?linked=1&continue=%2Fwork&extra=1', '/sign-in/recovery?linked=1&continue=%2Fwork']];
  for (const [oldPath, destination] of destinations) {
    for (const method of ['GET', 'HEAD']) {
      const response = await fetch(website + oldPath, { method, redirect: 'manual' });
      assert.equal(response.status, 307, `${method} ${oldPath}`);
      assert.equal(response.headers.get('location'), teamseed + destination);
      assert.equal(response.headers.get('cache-control'), 'private, no-store');
      assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
      assert.equal(response.headers.has('set-cookie'), false);
      assert.equal(await response.text(), '');
    }
  }
  for (const [path, method] of [['/work/unknown', 'GET'], ['/work/knowledge/bad%2Fid', 'GET'],
    ['/work', 'POST'], ['/auth/oidc/callback', 'GET'], ['/mcp', 'POST'], ['/api/v1/me', 'GET']]) {
    assert.equal((await fetch(website + path, { method, redirect: 'manual' })).status, 404, path);
  }
}

async function verifyInvitationBookmark(browser, operator) {
  await operator.goto(`${teamseed}/work/admin/memberships`);
  await operator.getByRole('navigation', { name: 'People and membership views' }).getByRole('link', { name: 'Invitations', exact: true }).click();
  await operator.getByRole('link', { name: 'Create investor invitation' }).click();
  await operator.getByLabel('Recipient email').fill('investor-applicant@example.invalid');
  await operator.getByRole('button', { name: 'Create investor invitation' }).click();
  const link = operator.getByRole('link', { name: 'Invitation link' });
  await expect(link).toBeVisible();
  const path = new URL(await link.getAttribute('href'), teamseed).pathname;
  const recipient = await browser.newPage();
  const other = await browser.newPage({ baseURL: teamseed });
  try {
    await signIn(recipient, website + path, 'applicant');
    await expect(recipient).toHaveURL(teamseed + path);
    await expect(recipient.getByText('Ready to accept', { exact: true })).toBeVisible();
    await signIn(other, '/work/account', 'employee');
    assert.equal((await other.goto(website + path))?.status(), 404);
    await expect(other).toHaveURL(teamseed + path);
    await expect(other.getByRole('button', { name: 'Accept invitation' })).toHaveCount(0);
  } finally {
    await recipient.close();
    await other.close();
  }
}

test('the split preserves every pinned workspace bookmark and sign-in alias', { skip: !website }, verifyBookmarkRedirects);

test('the split serves corporate pages, exact governance records, exports, and website-owned inquiries', { skip: !website }, async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await signIn(page, `${teamseed}/work/admin/organization`, 'operator');
    await page.getByRole('radio', { name: /^Use your website/ }).check();
    await page.getByRole('button', { name: 'Save settings' }).click();
    await expect(page.getByRole('status')).toContainText('Organization settings saved');
    const profile = await (await fetch(`${teamseed}/api/v1/public/workspace`)).json();
    assert.equal(profile.publicRecordOrigin, website);
    const corporate = await fetch(`${website}/api/v1/public/site`);
    assert.equal(corporate.status, 200);
    const content = await corporate.json();
    assert.equal(content.name, 'Fractal Synapse');
    assert.ok(content.offerings.some(({ path }) => path === '/what-we-do#platfolio'));
    for (const path of ['/what-we-do', '/purpose', '/cooperative', '/cooperative/membership', '/cooperative/membership/investors',
      '/cooperative/membership/investors/mini-prospectus.pdf', '/get-involved']) {
      assert.equal((await fetch(teamseed + path, { redirect: 'manual' })).status, 404, path);
    }
    assert.equal((await fetch(teamseed + '/', { redirect: 'manual' })).headers.get('location'), '/sign-in');

    for (const path of ['/', '/what-we-do', '/purpose', '/cooperative', '/cooperative/membership', '/record', originPath, exactPath]) {
      assert.equal((await page.goto(website + path))?.status(), 200, path);
      await expect(page.getByRole('link', { name: 'Sign in', exact: true })).toHaveAttribute('href', `${teamseed}/sign-in`);
    }
    await expect(page.getByRole('heading', { name: 'Individual ownership', level: 1 })).toBeVisible();
    await page.getByRole('link', { name: 'Sign in', exact: true }).click();
    await expect(page).toHaveURL(`${teamseed}/work`);
    assert.equal((await page.goto(`${website}${originPath}/versions/ver_missing`))?.status(), 404);
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
    await page.goto(`${website}/work/account/membership`);
    await expect(page).toHaveURL(`${teamseed}/work/account/membership`);
    const savedEdition = '/work/knowledge/doc_supplier_onboarding/versions/ver_supplier_onboarding_3';
    const resume = await browser.newPage();
    try {
      await signIn(resume, website + savedEdition, 'supplier');
      await expect(resume).toHaveURL(teamseed + savedEdition);
      await expect(resume.getByRole('heading', { name: 'Supplier onboarding', level: 1 })).toBeVisible();
    } finally { await resume.close(); }

    await withReferenceTime('2026-12-08T15:00:00.000Z', async () => {
      for (const selection of ['', '?shelves=purpose_and_objectives&shelves=strategies']) {
        const path = `/api/v1/public/knowledge-export${selection}`;
        const [upstream, downstream] = await Promise.all([fetch(teamseed + path), fetch(website + path)]);
        assert.equal(upstream.status, 200);
        assert.equal(downstream.status, 200);
        for (const header of ['content-disposition', 'content-type', 'cache-control']) {
          assert.equal(downstream.headers.get(header), upstream.headers.get(header));
        }
        const body = await downstream.text();
        assert.equal(body, await upstream.text());
        assert.ok(body.includes(`${website}${exactPath}`));
      }
    });

    const pdfPath = '/cooperative/membership/investors/mini-prospectus.pdf';
    const prospectus = await readFile(`docs/mockups${pdfPath}`);
    for (const path of [pdfPath, '/api/v1/public/investor-prospectus']) {
      const pdf = await fetch(website + path);
      assert.equal(pdf.status, 200);
      assert.equal(pdf.headers.get('content-type'), 'application/pdf');
      assert.equal(sha256(Buffer.from(await pdf.arrayBuffer())), sha256(prospectus));
    }

    const visitor = await browser.newPage();
    await visitor.goto(`${teamseed}/sign-in/recovery?linked=1`);
    await visitor.getByRole('link', { name: 'Contact Fractal Synapse' }).click();
    await expect(visitor).toHaveURL(`${website}/get-involved?topic=account_access#contact`);
    await visitor.close();
    await page.goto(`${website}/get-involved?topic=account_access#contact`);
    await expect(page.getByRole('link', { name: 'Check membership' })).toHaveAttribute('href',
      `${teamseed}/sign-in?continue=%2Fwork%2Faccount%2Fmembership`);
    const form = page.getByRole('form', { name: 'Contact Fractal Synapse' });
    await expect(form.getByLabel('Topic')).toHaveValue('account_access');
    await form.getByLabel('Name', { exact: true }).fill('Split audit');
    await form.getByLabel('Email address').fill(`${randomUUID()}@example.invalid`);
    await form.getByLabel('Message', { exact: true }).fill('Please help me check my account.');
    let receipt;
    const requests = [];
    await page.route('**/api/v1/public/inquiries', async (route) => {
      requests.push(route.request().headers()['idempotency-key']);
      const response = await route.fetch();
      assert.equal(response.status(), 201);
      const current = await response.json();
      if (requests.length === 1) {
        receipt = current;
        return route.abort('connectionreset');
      }
      assert.deepEqual(current, receipt);
      return route.fulfill({ response });
    });
    await form.getByRole('button', { name: 'Send message' }).click();
    await expect(form.getByRole('alert')).toBeVisible();
    await form.getByRole('button', { name: 'Retry submission' }).click();
    await expect(page.getByRole('heading', { name: 'Message received' })).toBeVisible();
    await expect(page.getByText(receipt.id, { exact: true })).toBeVisible();
    assert.equal(requests.length, 2);
    assert.equal(requests[0], requests[1]);
    await expect.poll(async () => {
      const mail = await (await fetch(`${process.env.WEBSITE_ACCEPTANCE_MAIL}/api/v1/messages?limit=50`)).json();
      return mail.messages.filter(({ Subject }) => Subject.includes(receipt.id)).length;
    }).toBe(1);

    await stack('stop', 'app');
    try {
      const library = '/record?type=strategy&goalSlug=pilot-self-hosted-deployments';
      const preview = '/record?type=strategy&export=preview&shelves=goals&shelves=strategies';
      for (const [path, title, action] of [
        [library, 'Governance documents unavailable', 'Try again'],
        [`${originPath}#public-benefit-objective`, 'Published record unavailable', 'Try again'],
        [`${exactPath}#public-benefit-objective`, 'Published record unavailable', 'Try again'],
      ]) {
        const response = await page.goto(website + path);
        assert.equal(response?.status(), 503, path);
        assert.equal(response?.headers()['cache-control'], 'no-store');
        await expect(page.getByRole('heading', { name: title })).toBeVisible();
        await expect(page.getByRole('link', { name: action, exact: true })).toHaveAttribute('href', path);
      }
      const unavailable = await page.goto(website + preview);
      assert.equal(unavailable?.status(), 503);
      assert.equal(unavailable?.headers()['cache-control'], 'no-store');
      await expect(page.getByRole('status')).toContainText('Teamseed is temporarily unavailable');
      const exportForm = page.getByRole('region', { name: 'Export knowledge' });
      await expect(exportForm.getByRole('checkbox', { name: 'Goals' })).toBeChecked();
      await expect(exportForm.getByRole('checkbox', { name: 'Strategies' })).toBeChecked();
      await expect(exportForm.getByRole('checkbox', { name: 'Bylaws' })).not.toBeChecked();
      const retry = page.waitForResponse(response => response.request().isNavigationRequest());
      await exportForm.getByRole('button', { name: 'Retry preview' }).click();
      const retryResponse = await retry;
      assert.equal(retryResponse.status(), 503);
      const retryUrl = new URL(retryResponse.url());
      assert.equal(retryUrl.pathname, '/record');
      assert.equal(retryUrl.searchParams.get('type'), 'strategy');
      assert.equal(retryUrl.searchParams.get('export'), 'preview');
      assert.deepEqual(retryUrl.searchParams.getAll('shelves'), ['goals', 'strategies']);
      await expect(page.getByRole('status')).toContainText('Teamseed is temporarily unavailable');
      assert.equal((await fetch(`${website}/api/v1/public/knowledge-xml/current/preview?shelves=goals&shelves=strategies`)).status, 503);
      await page.goto(website + exactPath + '#public-benefit-objective');
      assert.equal((await fetch(`${website}/readyz`)).status, 200);
    } finally {
      await stack('up', '--wait', '--wait-timeout', '120', 'app');
    }
    await page.getByRole('link', { name: 'Try again', exact: true }).click();
    await expect(page).toHaveURL(`${website}${exactPath}#public-benefit-objective`);
    await expect(page.getByRole('heading', { name: 'Individual ownership', level: 1 })).toBeVisible();
    await verifyInvitationBookmark(browser, page);
  } finally { await browser.close(); }
});
