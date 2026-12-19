import { readFile } from 'node:fs/promises';
import { chromium, expect } from '@playwright/test';
import { readCatalog } from '../catalog.mts';
import { withReferenceTime } from '../reference-time.mts';
import { evaluatePage, writeReport } from '../report.mts';
import { visualEnvironment } from '../session.mts';
import { sessionCommands } from './governance-fixture.mts';
import { afterRename, beforeOpening, closing, openAndRenameRiverbendBallot, opening, policyName, signInRiverbend, stageRiverbendBallot, title } from './riverbend-ballot-fixture.mts';
import { exactPath as policyPath, renamedChamber, rules, sample, versionId as policyVersion } from './riverbend-voting-policy-fixture.mts';
import { verify } from './screen.mts';

const { origin } = visualEnvironment();
if (process.env.TEAMSEED_AUDIT_FIXTURE === 'fractalsynapse' || process.env.TEAMSEED_ORGANIZATION_NAME !== 'Riverbend Cooperative') {
  throw new Error('Use the neutral visual single-stack audit for Riverbend ballot.');
}

const slug = 'ballot';
const folder = 'docs/split-mockups/phase-2/work/governance/ballots/ballot_delivery';
const mock = name => ({ 1440: `${folder}/${name}.png`, 390: `${folder}/${name}-mobile.png` });
const { ballot, version: candidate, operator, representative, applicant } = await stageRiverbendBallot();
const { path } = ballot;
const endpoint = `/api/v1/ballots/${ballot.id}`;
const people = { 'ballot operator': operator, representative, 'verified applicant': applicant };
const settings = { slug, desktopContext: true, mobileHeight: 854,
  authenticate: (page, destination, role) => signInRiverbend(page, destination, people[role]),
};
const electorate = () => sample.map(({ key, name, eligible }) => ({ class: key, chamberName: name,
  eligibleSlots: eligible, eligibleWeight: String(eligible) }));
const castButton = page => page.getByRole('button', { name: 'Cast vote', exact: true });

async function readDetail(page, state) {
  const response = await page.request.get(endpoint);
  expect(response.status()).toBe(200);
  const detail = await response.json();
  expect(detail).toMatchObject({ ballot: { id: ballot.id, state, closesAt: closing, mode: 'binding' },
    candidate: { id: candidate.id, number: 2, title }, policy: { id: policyVersion, path: policyPath, rules }, policyEditionNumber: 2 });
  await expect(page.getByRole('link', { name: policyName, exact: true })).toHaveAttribute('href', policyPath);
  await expect(page.getByRole('link', { name: 'Review all 2 section changes' })).toHaveAttribute('href', `${candidate.path}?tab=changes`);
  await expect(page.getByText('2 sections affected', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Read exact candidate' })).toHaveAttribute('href', candidate.path);
  await expect(page.getByRole('link', { name: '← Proposal' })).toHaveAttribute('href', `/work/governance/proposals/${ballot.proposalId}`);
  await expect(page.getByRole('navigation', { name: 'Governance', exact: true }).getByRole('link', { name: 'Ballots' })).toHaveAttribute('aria-current', 'page');
  await expect(page.locator(`time[datetime="${closing}"]`)).toBeVisible();
  return detail;
}

const projected = await withReferenceTime(beforeOpening, () => verify({ ...settings, variant: 'riverbend-scheduled', cases: [
  { state: 'scheduled-five-chamber-ballot', role: 'ballot operator', path, mockup: mock('ballot-scheduled'),
    async check(page) {
      const detail = await readDetail(page, 'scheduled');
      expect(detail.electorate).toEqual({ status: 'projected', asOf: beforeOpening, classes: electorate() });
      const panel = page.getByRole('region', { name: 'Projected electorate' });
      for (const { name } of sample) await expect(panel.getByText(name, { exact: true })).toBeVisible();
      await expect(castButton(page)).toHaveCount(0);
      await expect(page.locator(`time[datetime="${opening}"]`)).toBeVisible();
      await expect(panel.getByText('Review cancellation', { exact: true })).toBeVisible();
    },
  },
] }));

const fixtureBrowser = await chromium.launch();
try {
  const page = await fixtureBrowser.newPage({ baseURL: origin });
  await signInRiverbend(page, '/work/account', operator);
  const actor = await sessionCommands(page);
  const detail = await openAndRenameRiverbendBallot(actor, ballot.id);
  expect(detail.electorate).toEqual({ status: 'frozen', asOf: opening, classes: electorate() });
} finally {
  await fixtureBrowser.close();
}

let receipt;
const frozen = await withReferenceTime(afterRename, () => verify({ ...settings, variant: 'riverbend-open', cases: [
  { state: 'frozen-five-chamber-ballot-operator', role: 'ballot operator', path, mockup: mock('ballot-manage'),
    async check(page) {
      const detail = await readDetail(page, 'open');
      expect(detail.electorate).toEqual({ status: 'frozen', asOf: opening, classes: electorate() });
      const panel = page.getByRole('region', { name: 'Frozen electorate' });
      for (const { name } of sample) await expect(panel.getByText(name, { exact: true })).toBeVisible();
      await expect(panel.getByText(renamedChamber, { exact: true })).toHaveCount(0);
      await expect(panel.locator('time')).toHaveAttribute('datetime', opening);
      await expect(castButton(page)).toHaveCount(0);
    },
    async after(page) {
      await page.getByText('Review cancellation', { exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Cancel voting on v2?' })).toBeVisible();
      await expect(page.getByLabel('Reason for cancellation')).toBeVisible();
    },
  },
  { state: 'frozen-five-chamber-ballot-representative', role: 'representative', path, mockup: mock('ballot-open'),
    async check(page) {
      const detail = await readDetail(page, 'open');
      expect(detail.electorate).toBeUndefined();
      expect(detail.slots).toHaveLength(1);
      expect(detail.slots[0]).toMatchObject({ state: 'eligible', class: 'delivery-partners', chamberName: 'Delivery partners',
        representedName: 'Northline Logistics', weight: '1' });
      expect(detail.choices).toEqual(['approve', 'reject', 'abstain']);
      await expect(page.getByText(/Northline Logistics/)).toBeVisible();
      await expect(page.getByText('Delivery partners', { exact: false }).first()).toBeVisible();
      await expect(page.getByText('1 vote', { exact: true })).toBeVisible();
      await expect(page.getByText('10%', { exact: true }).first()).toBeVisible();
      await expect(page.getByText('Review cancellation', { exact: true })).toHaveCount(0);
      await expect(castButton(page)).toBeDisabled();
    },
    async after(page, { width }) {
      const approval = page.getByRole('radio', { name: /^Approve v2/ });
      const policyDisclosure = page.locator('summary').filter({ hasText: /^How votes count$/ });
      await approval.check();
      await policyDisclosure.click();
      await expect(page.getByRole('region', { name: 'Voting rules', exact: true }).getByRole('link', { name: policyName })).toHaveAttribute('href', policyPath);
      await policyDisclosure.click();
      await expect(approval).toBeChecked();
      await expect(castButton(page)).toBeEnabled();
      // Capture both uncast viewports before the irreversible vote in the disposable database.
      if (width !== 390) return;
      const cast = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === `${endpoint}/cast`);
      await castButton(page).click();
      const response = await cast;
      expect(response.status()).toBe(200);
      expect(response.request().postDataJSON()).toMatchObject({ candidateVersionId: candidate.id, choice: 'approve' });
      receipt = await response.json();
      const receiptLink = page.getByRole('link', { name: 'Open vote receipt' });
      await expect(receiptLink).toHaveAttribute('href', receipt.path);
      const exact = await page.request.get(`${endpoint}/receipts/${receipt.id}`);
      expect(exact.status()).toBe(200);
      expect(await exact.json()).toMatchObject({ ballotId: ballot.id, candidateVersionId: candidate.id, class: 'delivery-partners',
        chamberName: 'Delivery partners' });
    },
  },
  { state: 'unauthorized-ballot', role: 'verified applicant', path, status: 404, async check(page) {
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
    expect((await page.request.get(endpoint)).status()).toBe(403);
    if (receipt) expect((await page.request.get(`${endpoint}/receipts/${receipt.id}`)).status()).toBe(403);
  } },
] }));

const entry = (await readCatalog()).find(item => item.id === slug);
const screens = entry.screens.filter(({ file }) => file.startsWith(folder + '/'));
const exceptions = JSON.parse(await readFile('tests/visual/exceptions.json', 'utf8'));
const report = evaluatePage({ ...entry, screens }, [...projected, ...frozen], true, exceptions);
await writeReport([report]);
if (!report.closes) process.exitCode = 1;
