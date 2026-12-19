import { readFile } from 'node:fs/promises';
import { chromium, expect } from '@playwright/test';
import { provisionNeutralParticipant } from '../../acceptance/neutral-fixture.ts';
import { readCatalog } from '../catalog.mts';
import { sql } from '../db.mts';
import { withReferenceTime } from '../reference-time.mts';
import { evaluatePage, writeReport } from '../report.mts';
import { visualEnvironment } from '../session.mts';
import { sessionCommands } from './governance-fixture.mts';
import { afterRename, openAndRenameRiverbendBallot, signInRiverbend, stageRiverbendBallot, title } from './riverbend-ballot-fixture.mts';
import { verify } from './screen.mts';
import { pinVoteReceipt } from './vote-receipt-fixture.mts';

const { origin } = visualEnvironment();
if (process.env.TEAMSEED_AUDIT_FIXTURE === 'fractalsynapse' || process.env.TEAMSEED_ORGANIZATION_NAME !== 'Riverbend Cooperative') {
  throw new Error('Use the neutral visual single-stack audit for the Riverbend vote receipt.');
}

const slug = 'vote-receipt';
const receiptId = 'vote_delivery_maya';
const receivedAt = '2026-12-13T15:20:00.000Z';
const folder = `docs/split-mockups/phase-2/work/governance/ballots/ballot_delivery/receipts/${receiptId}`;
const { ballot, version: candidate, operator, representative, applicant } = await stageRiverbendBallot();
const ballotParams = { ballotId: ballot.id };
const otherVoter = await provisionNeutralParticipant({ firstName: 'Avery', lastName: 'Chen' });
sql(`UPDATE memberships SET participant_id = '${otherVoter.participantId}' WHERE id = 'mem_riverbend_community_1';`);
const people = { voter: representative, operator, 'verified applicant': applicant, 'other voter': otherVoter };
const browser = await chromium.launch();

try {
  async function commands(person) {
    const page = await browser.newPage({ baseURL: origin });
    await signInRiverbend(page, '/work/account', person);
    return sessionCommands(page);
  }
  const administrator = await commands(operator);
  await openAndRenameRiverbendBallot(administrator, ballot.id);
  const member = await commands(representative);
  const receipt = await withReferenceTime(receivedAt, async () => {
    const detail = await member.read('getBallot', ballotParams);
    const slot = detail.slots.find(({ state }) => state === 'eligible');
    expect(slot).toMatchObject({ class: 'delivery-partners', chamberName: 'Delivery partners', representedName: 'Northline Logistics' });
    return member.write('castVote', { candidateVersionId: candidate.id, participationId: slot.id, choice: 'approve' }, ballotParams);
  });
  const pinned = pinVoteReceipt(receipt, receiptId);
  try {
    const endpoint = pinned.path.replace('/work/governance', '/api/v1');
    const settings = { slug, desktopContext: true, mobileHeight: 875,
      authenticate: (page, destination, role) => signInRiverbend(page, destination, people[role]),
    };
    async function checkReceipt(page) {
      await expect(page.getByRole('heading', { name: 'Vote receipt', level: 1 })).toBeVisible();
      await expect(page.getByText(`${title} · Candidate v2`, { exact: true })).toBeVisible();
      const panel = page.getByRole('region', { name: 'Private receipt' });
      await expect(panel.getByRole('link', { name: `${title} · v2` })).toHaveAttribute('href', candidate.path);
      await expect(panel).toContainText('Delivery partners · Northline Logistics');
      await expect(panel).toContainText(receiptId);
      await expect(panel.locator('time')).toHaveAttribute('datetime', receivedAt);
      await expect(panel.getByRole('link', { name: 'Return to ballot' })).toHaveAttribute('href', ballot.path);
      const response = await page.request.get(endpoint);
      expect(response.status()).toBe(200);
      const saved = await response.json();
      expect(saved).toEqual({ ...receipt, id: receiptId, path: pinned.path });
      expect(saved).not.toHaveProperty('choice');
    }
    const states = await withReferenceTime(afterRename, () => verify({ ...settings, variant: 'riverbend-receipt', cases: [
      { state: 'receipt-after-rename', role: 'voter', path: pinned.path, check: checkReceipt,
        mockup: { 1440: `${folder}/historic-receipt.png`, 390: `${folder}/historic-receipt-mobile.png` } },
      ...['operator', 'verified applicant', 'other voter'].map(role => ({ state: 'private-receipt-hidden', role, path: pinned.path, status: 404,
        async check(page) {
          await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
          expect((await page.request.get(endpoint)).status()).toBe(role === 'other voter' ? 404 : 403);
        },
      })),
    ] }));
    await withReferenceTime(afterRename, async () => {
      const cancelled = await administrator.write('cancelBallot', { candidateVersionId: candidate.id, reason: 'Riverbend receipt cancellation check.' }, ballotParams);
      expect(cancelled.state).toBe('cancelled');
      await member.page.goto(pinned.path);
      await checkReceipt(member.page);
    });

    const entry = (await readCatalog()).find(item => item.id === slug);
    const screens = entry.screens.filter(({ file }) => file.startsWith(folder + '/'));
    const exceptions = JSON.parse(await readFile('tests/visual/exceptions.json', 'utf8'));
    const report = evaluatePage({ ...entry, screens }, states, true, exceptions);
    await writeReport([report]);
    if (!report.closes) process.exitCode = 1;
  } finally {
    pinned.restore();
  }
} finally {
  await browser.close();
}
