import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium, expect } from '@playwright/test';
import type { FoundingReceipt } from '../../packages/founding/src/model.ts';
import type { Snapshot } from '../../packages/founding/src/draft-model.ts';
import { readRecordedCards, recordedEditionApiPath, verifyFoundingReceipt, verifyRecordedCards } from '../acceptance/founding-receipt.mts';
import { sql } from './db.mts';
import { foundingCaptures } from './founding-captures.mts';
import { verifyFoundingPolicyReader } from './founding-policy-reader.mts';

const origin = process.env.TEAMSEED_ACCEPTANCE_ORIGIN;
assert.match(process.env.TEAMSEED_AUDIT_PROJECT ?? '', /^teamseed-audit-\d+$/);
assert.ok(origin && process.env.TEAMSEED_AUDIT_RESTORE_DIR, 'Run with the retained installation restore audit.');
process.env.TEAMSEED_FOUNDING_RECEIPT_VISUAL ??= 'gate';
const captures = await foundingCaptures('founding-setup', 'receipt');
const subject = sql("SELECT subject FROM installation_founding WHERE state = 'completed';");
assert.match(subject, /^[a-f0-9-]{36}$/);
const { identityAdmin, signIntoProvider } = await import('./scenarios/provider-fixture.mts');
const account = '/admin/realms/teamseed/users/' + subject;
const founder = await identityAdmin(account);
assert.equal(founder.status, 200);
const { username, emailVerified } = await founder.json() as { username: string; emailVerified: boolean };
assert.equal(emailVerified, true);
const password = randomUUID();
const changed = await identityAdmin(account + '/reset-password', {
  method: 'PUT', body: JSON.stringify({ type: 'password', value: password, temporary: false }),
});
assert.equal(changed.status, 204);

const browser = await chromium.launch({ args: ['--disable-partial-raster'] });
let passed = false;
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 868 }, deviceScaleFactor: 1,
    locale: 'en-US', timezoneId: 'America/New_York' });
  await page.goto(origin + '/sign-in?provider=teamseed&continue=%2Fsetup');
  await signIntoProvider(page, { username, password });
  await expect(page.getByRole('heading', { name: 'Founding receipt' })).toBeVisible();
  const setup = origin + '/api/v1/installation/setup';
  const recorded = await page.request.get(setup);
  assert.equal(recorded.status(), 200);
  const { receipt } = await recorded.json() as { receipt: FoundingReceipt };
  assert.equal(receipt.organizationName, 'Fractal Synapse Labs LCA PBC');
  assert.equal(receipt.recordedAt, '2026-12-13T05:37:38.063Z');
  assert.equal(receipt.bylaws.sourceDraftNumber, 4);
  const inputs = receipt.recordedInputs!;
  assert.equal(inputs.objectives.length, 3);
  assert.deepEqual(inputs.chambers.map(chamber => [chamber.name, chamber.sections.length]), [
    ['Employees', 21], ['Customers', 21], ['Suppliers', 21], ['Investors', 21],
  ]);
  const exact = await page.request.get(setup + '/documents/bylaws/drafts/' + receipt.bylaws.sourceDraftId);
  assert.equal(exact.status(), 200);
  await verifyFoundingReceipt(page, receipt, await exact.json() as Snapshot);
  await page.goto('about:blank');
  await page.goto(origin + '/setup');
  const cards = await readRecordedCards(page, receipt);
  await verifyRecordedCards(page, receipt, cards);
  const chambers = page.locator('.chambers');
  await expect(chambers.locator('[open]')).toHaveCount(0);
  await captures.capture(page, 'receipt', 'founding administrator', 'Reopen the completed receipt with all chambers collapsed');
  const customers = chambers.locator(':scope > details').filter({ has: page.getByText('Customers', { exact: true }) });
  const chamberToggle = customers.locator(':scope > summary');
  await chamberToggle.press('Enter');
  const articleToggles = customers.locator('details.article > summary');
  await expect(articleToggles).toHaveCount(6);
  await expect(customers.locator('details.article[open]')).toHaveCount(0);
  await expect(customers.getByRole('link')).toHaveCount(0);
  await expect(chambers.locator(':scope > details[open]')).toHaveCount(1);
  await chamberToggle.blur();
  await captures.capture(page, 'chamber-articles', 'founding administrator', 'Open Customers to see the saved article titles with all articles collapsed');
  const article = articleToggles.filter({ hasText: /^Article II ·/ });
  await article.press('Enter');
  await expect(customers.getByRole('link', { name: '§2.3 Customer patrons' })).toBeVisible();
  await expect(customers.getByRole('link')).toHaveCount(5);
  await expect(customers.locator('details.article[open]')).toHaveCount(1);
  await article.blur();
  await captures.capture(page, 'article-expanded', 'founding administrator', 'Open Article II and verify the exact clause while other articles and chambers stay collapsed');
  for (const toggle of await articleToggles.all()) {
    const open = await toggle.evaluate(element => element.parentElement?.hasAttribute('open'));
    if (!open) await toggle.click();
  }
  await expect(customers.getByRole('link')).toHaveCount(21);
  await page.getByRole('button', { name: 'Help: Use the founding receipt' }).click();
  await expect(page.getByRole('dialog', { name: 'Use the founding receipt' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await page.getByRole('link', { name: 'Manage people & memberships' }).click();
  await expect(page.getByRole('heading', { name: 'People & memberships', exact: true })).toBeVisible();
  await page.goto(origin + '/setup');
  const objective = page.locator('.objectives-card').getByRole('link', { name: cards.objectives[0].title, exact: true });
  await objective.click();
  await expect(page).toHaveURL(new URL(inputs.objectives[0].edition.path, origin).href);

  if (process.argv.includes('--policy-preview')) await verifyFoundingPolicyReader(page, receipt);

  const unavailable = inputs.objectives[0].edition;
  await page.route(origin + recordedEditionApiPath(unavailable), route => route.fulfill({ status: 404 }));
  await page.goto(origin + '/setup');
  await expect(page.locator('.objectives-card').getByRole('link', { name: cards.objectives[1].title, exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Read objective 1', exact: true })).toHaveAttribute('href', unavailable.path);
  await expect(page.locator('.purpose-markdown > p')).toBeVisible();
  await page.route(origin + recordedEditionApiPath(inputs.purpose), route => route.fulfill({ status: 404 }));
  await page.reload();
  await expect(page.locator('.objectives-card').getByRole('link', { name: cards.objectives[1].title, exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Read purpose', exact: true })).toHaveAttribute('href', inputs.purpose.path);
  await expect(page.locator('.purpose-markdown')).toHaveCount(0);
  passed = true;
} finally {
  await browser.close();
  if (passed) await captures.finish(true);
  else await captures.finish(false).catch(() => {});
}
