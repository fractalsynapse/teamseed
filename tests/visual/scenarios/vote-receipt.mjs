import { readFile } from 'node:fs/promises';
import { chromium, expect } from '@playwright/test';
import { artifacts } from '../session.mjs';
import { paintWorkspaceAtReferenceWidths, verify } from './screen.mjs';
import { session } from './governance-fixture.mjs';
import { pinVoteReceipt, referenceReceiptId } from './vote-receipt-fixture.mjs';
import { clearUnreadFixture, showThreeUnread } from '../notice-count-fixture.mjs';
import { withProfileNames } from '../profile-names.ts';

const references = `docs/mockups/work/governance/ballots/ballot_supplier_onboarding_v4/receipts/${referenceReceiptId}`;
const mockup = (wide, compact) => ({1440: `${references}/${wide}.png`, 390: `${references}/${compact}.png`});
const { castWide, closed, closedReceipt, cancelled, cancelledReceipt } = JSON.parse(
  await readFile(new URL('ballot-page-fixtures-approved-014.json', artifacts('./')), 'utf8'));
const browser = await chromium.launch();
let sandboxReceipt;
try {
  const supplier = await session(browser, 'supplier');
  const sandbox = await supplier.read('getBallot', { ballotId: castWide.id });
  const ownReceipt = sandbox.slots.find((slot) => slot.receiptId)?.receiptId;
  expect(ownReceipt).toBeTruthy();
  sandboxReceipt = await supplier.read('getVoteReceipt', { ballotId: castWide.id, receiptId: ownReceipt });
} finally {
  await browser.close();
}

const panel = page => page.getByRole('region', { name: 'Private receipt' });
const endpoint = path => path.replace('/work/governance', '/api/v1');
async function facts(page, ballot, path, receiptId) {
  await expect(page.getByRole('heading', { name: 'Vote receipt', level: 1 })).toBeVisible();
  await expect(panel(page)).toContainText('Supplier chamber · Northline Systems');
  await expect(panel(page)).toContainText(receiptId);
  await expect(panel(page).locator('time')).toHaveAttribute('datetime', '2026-12-04T15:20:00.000Z');
  await expect(panel(page).getByRole('link', { name: 'Return to ballot' })).toHaveAttribute('href', ballot.path);
  await expect(panel(page).getByRole('link', { name: 'Supplier onboarding · v4' })).toHaveAttribute('href',
    new RegExp('/versions/' + ballot.candidateVersionId + '$'));
  const response = await page.request.get(endpoint(path));
  expect(response.status()).toBe(200);
  const record = await response.json();
  expect(record).toMatchObject({ id: receiptId, ballotId: ballot.id, candidateVersionId: ballot.candidateVersionId });
  expect(record).not.toHaveProperty('choice');
}

const view = { slug: 'vote-receipt', desktopChromium: true, desktop: [1440, 868], mobileHeight: 844 };
async function capture(state, ballot, receipt, references, message) {
  const pinned = pinVoteReceipt(receipt);
  try {
    await verify({ ...view, variant: state, cases: [{
      state, role: 'supplier', path: pinned.path, mockup: references, viewportCapture: true,
      prepareImage: paintWorkspaceAtReferenceWidths,
      async check(page) {
        await facts(page, ballot, pinned.path, referenceReceiptId);
        await expect(panel(page)).toContainText(message);
      },
    }] });
  } finally {
    pinned.restore();
  }
}

showThreeUnread('supplier-delegate', 'doc_supplier_onboarding', 'ver_supplier_onboarding_3');
try {
  await withProfileNames({'supplier-delegate': 'Avery Chen'}, async () => {
    await capture('default', castWide, sandboxReceipt, mockup('index', 'mobile'), 'Your vote was recorded for this sandbox ballot.');
    await capture('binding-vote', closed, closedReceipt, mockup('binding-vote', 'binding-vote-mobile'), 'Your vote on v4 was recorded.');
  });
  await verify({ ...view, variant: 'access', cases: [
    { state: 'cancelled-ballot', role: 'supplier', path: cancelledReceipt.path,
      async check(page) { await facts(page, cancelled, cancelledReceipt.path, cancelledReceipt.id); } },
    ...['operator', 'customer', 'employee', 'applicant'].map(role => ({
      state: 'other-reader', role, path: sandboxReceipt.path, status: 404,
      async check(page) {
        await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
        expect((await page.request.get(endpoint(sandboxReceipt.path))).status()).toBe(role === 'applicant' ? 403 : 404);
      },
    })),
  ] });
} finally {
  clearUnreadFixture();
}
