import { readFile } from 'node:fs/promises';
import { chromium, expect } from '@playwright/test';
import { sandboxMcpClient } from '../../acceptance/live-clients.ts';
import { provisionNeutralMcpToken } from '../../acceptance/neutral-fixture.ts';
import { readCatalog } from '../catalog.mts';
import { sql } from '../db.mts';
import { withReferenceTime } from '../reference-time.mts';
import { evaluatePage, writeReport } from '../report.mts';
import { visualEnvironment } from '../session.mts';
import { stageFinalizationVotes } from './finalization-votes.mts';
import { sessionCommands } from './governance-fixture.mts';
import { afterRename, openAndRenameRiverbendBallot, signInRiverbend, stageRiverbendBallot } from './riverbend-ballot-fixture.mts';
import { exactPath as policyPath, renamedChamber, sample, versionId as policyVersion } from './riverbend-voting-policy-fixture.mts';
import { verify, verifyCopiedCitation } from './screen.mts';

const { origin } = visualEnvironment();
if (process.env.TEAMSEED_AUDIT_FIXTURE === 'fractalsynapse' || process.env.TEAMSEED_ORGANIZATION_NAME !== 'Riverbend Cooperative') {
  throw new Error('Use the neutral visual single-stack audit for Riverbend Decision detail.');
}

const slug = 'decision';
const folder = 'docs/split-mockups/phase-2/work/governance/decisions/dec_delivery';
const decidedAt = '2026-12-16T22:15:00.000Z';
const votedAt = '2026-12-13T15:20:00.000Z';
const { proposal, ballot, version: candidate, operator, representative, applicant } = await stageRiverbendBallot();
const params = { ballotId: ballot.id };
const browser = await chromium.launch();
let decision;

try {
  async function commands(person) {
    const page = await browser.newPage({ baseURL: origin });
    await signInRiverbend(page, '/work/account', person);
    return sessionCommands(page);
  }
  const administrator = await commands(operator);
  await openAndRenameRiverbendBallot(administrator, ballot.id);
  const member = await commands(representative);
  const chamberParams = { chamberId: 'chamber_delivery-partners' };
  await withReferenceTime(afterRename, async () => {
    const chamber = await member.read('getChamber', chamberParams);
    expect(chamber.chamber.name).toBe(renamedChamber);
    expect(chamber.visibleActivity).toContainEqual(expect.objectContaining({ path: ballot.path,
      stateLabel: 'Open', candidateNumber: candidate.number, chamberName: 'Delivery partners' }));
  });
  await withReferenceTime(votedAt, async () => {
    const { slots: [slot] } = await member.read('getBallot', params);
    expect(slot).toMatchObject({ class: 'delivery-partners', chamberName: 'Delivery partners', state: 'eligible' });
    await member.write('castVote', { candidateVersionId: candidate.id, participationId: slot.id, choice: 'approve' }, params);
  });
  // Fill the other chambers with reproducible votes. The representative's ballot is cast through HTTP above.
  const votes = Object.fromEntries(sample.filter(({ key }) => key !== 'delivery-partners').map(({ key, eligible }) => [key, [eligible / 2, 0, 0]]));
  stageFinalizationVotes(ballot.id, votedAt, votes);
  await withReferenceTime(decidedAt, async () => {
    decision = await administrator.write('finalizeBallot', { candidateVersionId: candidate.id, policyVersionId: policyVersion }, params);
    expect(decision).toMatchObject({ mode: 'binding', outcome: 'adopted', decidedAt, effectiveAt: decidedAt,
      candidateVersionId: candidate.id, adoptedVersionId: candidate.id, policyVersionId: policyVersion, documentTitle: candidate.title });
    expect(decision.classTallies.map(({ class: key, chamberName: name, eligibleSlots: eligible, quorumMet }) => ({ key, name, eligible, quorumMet })))
      .toEqual(sample.map((chamber) => ({ ...chamber, quorumMet: true })));
    expect(await member.read('getDecision', { decisionId: decision.id })).toEqual(decision);
    expect((await member.read('getChamber', chamberParams)).visibleActivity).toContainEqual(expect.objectContaining({
      path: decision.path, candidateNumber: candidate.number, chamberName: 'Delivery partners',
    }));
    await member.page.goto('/work/governance/chambers/chamber_delivery-partners');
    await expect(member.page.getByRole('heading', { name: renamedChamber })).toBeVisible();
    const recordedActivity = member.page.getByRole('region', { name: 'Visible activity' });
    await expect(recordedActivity.getByText('Adopted · Candidate v2 · Delivery partners at ballot opening')).toBeVisible();
    await expect(recordedActivity.getByRole('link', { name: candidate.title })).toHaveAttribute('href', decision.path);
    expect((await member.read('getDocument', { documentId: decision.documentId })).effectiveVersion.id).toBe(candidate.id);
    expect((await member.read('getBallot', params)).ballot.state).toBe('finalized');
    await verifyMcp(member, decision);
    const findNotice = async () => (await member.read('listNotices')).items.find(({ path }) => path === decision.path);
    await expect.poll(findNotice).toMatchObject({ topic: 'decision', readAt: null });
    const notice = await findNotice();
    expect(await member.write('markNoticeRead', undefined, { noticeId: notice.id })).toMatchObject({ readAt: expect.any(String) });
    await verifyAdmissionEvidence(administrator, decision);
  });
} finally {
  await browser.close();
}

async function verifyAdmissionEvidence(administrator, record) {
  const membershipId = 'mem_riverbend_admission_evidence';
  sql(`INSERT INTO memberships (id, workspace_id, participant_id, class, source, state, admission_mode, pending_since)
    SELECT '${membershipId}', workspace_id, '${applicant.participantId}', 'delivery-partners',
      'teamseed_invitation', 'pending', 'recorded_governance_decision', '${decidedAt}' FROM installation_workspace;`);
  const { page } = administrator;
  await page.goto(`/work/admin/memberships/${membershipId}`);
  const choice = page.getByLabel('Exact governing decision');
  await expect(choice).toBeVisible();
  await expect(choice.locator(`option[value="${record.id}"]`)).toHaveText(record.documentTitle);
  await expect(page.getByRole('link', { name:'Read selected decision' })).toHaveCount(0);
  await choice.selectOption(record.id);
  await expect(page.getByRole('link', { name:'Read selected decision' })).toHaveAttribute('href', record.path);
  await page.getByLabel('How this decision applies').fill('The adopted decision authorizes this exact holding.');
  await page.getByRole('button', { name:'Record verified decision' }).click();
  const evidence = page.getByRole('region', { name:'Admission rule' }).getByRole('link', { name: record.documentTitle });
  await expect(evidence).toHaveAttribute('href', record.path);
  await page.getByLabel('Private reason').fill('Verified the governing decision and the exact holding.');
  await page.getByLabel('Member-facing explanation (optional)').fill('The cooperative approved this holding.');
  await page.getByRole('button', { name:'Record admission outcome' }).click();
  await expect(page.getByRole('heading', { name:'Admission recorded' })).toBeVisible();
  await expect(page.getByRole('region', { name:'Recorded decision' }).getByRole('link', { name: record.documentTitle })).toHaveAttribute('href', record.path);
}

async function verifyMcp(member, record) {
  const { client, transport } = sandboxMcpClient(await provisionNeutralMcpToken());
  const expiresAt = new Date(Math.max(Date.now(), Date.parse(decidedAt)) + 3_600_000).toISOString();
  sql(`INSERT INTO authority_grants (id, workspace_id, participant_id, capabilities, issued_by, reason)
    SELECT 'authority_riverbend_decision_agent', workspace_id, '${representative.participantId}', ARRAY['agents:manage'], 'audit-fixture', 'Disposable audit'
    FROM installation_workspace;`);
  const grant = await member.write('createAgentGrant', { agentId: 'sponsored-drafter', scopes: ['decisions:read'],
    targetIds: [record.documentId], expiresAt }, {}, 201);
  try {
    await client.connect(transport);
    const listed = await client.callTool({ name: 'teamseed_list_decisions', arguments: { documentId: record.documentId } });
    expect(listed.structuredContent).toMatchObject({ ok: true, result: { items: [record] } });
    const exact = await client.callTool({ name: 'teamseed_get_decision', arguments: { decisionId: record.id } });
    expect(exact.structuredContent).toEqual({ ok: true, result: record });
    const { contents: [content] } = await client.readResource({ uri: record.citationUri });
    expect(JSON.parse(content.text)).toEqual(record);
  } finally {
    await client.close();
    await member.write('revokeAgentGrant', { expectedRevision: grant.revision, reason: 'End the decision read fixture.' }, { grantId: grant.id });
  }
}

const endpoint = `/api/v1/decisions/${decision.id}`;
const people = { 'authorized member': representative, 'verified applicant': applicant };
const totals = page => page.getByRole('list', { name: 'Vote totals by chamber' });
async function checkDecision(page) {
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { name: 'Decision', level: 1 })).toBeVisible();
  await expect(main.getByRole('link', { name: '← Decisions', exact: true })).toHaveAttribute('href', '/work/governance/decisions');
  await expect(main.getByRole('navigation', { name: 'Governance' }).getByRole('link', { name: 'Decisions' })).toHaveAttribute('aria-current', 'page');
  const outcome = main.getByRole('region', { name: 'Recorded outcome' });
  await expect(outcome.getByRole('heading', { name: 'Adopted' })).toBeVisible();
  await expect(outcome.locator('time')).toHaveCount(2);
  for (const instant of await outcome.locator('time').all()) await expect(instant).toHaveAttribute('datetime', decidedAt);
  await expect(outcome.locator(`a[href="${candidate.path}"]`)).toBeVisible();
  await expect(outcome.getByRole('link', { name: 'Proposal and changes' })).toHaveAttribute('href', `${proposal.path}?candidateVersionId=${candidate.id}`);
  await expect(outcome.locator(`a[href="${ballot.path}"]`)).toBeVisible();
  await expect(outcome.locator(`a[href="${policyPath}"]`)).toBeVisible();
  const chambers = main.getByRole('region', { name: 'Recorded chamber results' });
  for (const { name, eligible } of sample) {
    const row = chambers.getByRole('listitem').filter({ hasText: name });
    await expect(row).toContainText(`${eligible} eligible`);
    await expect(row).toContainText('Quorum met');
  }
  await expect(main.getByText(renamedChamber, { exact: true })).toHaveCount(0);
  await expect(main.getByRole('link', { name: /Preview public/ })).toHaveCount(0);
  const response = await page.request.get(endpoint);
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual(decision);
}

const cases = [
  { state: 'decision-after-rename', role: 'authorized member', path: decision.path,
    mockup: { 1440: `${folder}/historic-decision.png`, 390: `${folder}/historic-decision-mobile.png` },
    async check(page) {
      await checkDecision(page);
      await expect(totals(page)).toBeHidden();
    },
    async after(page) {
      const main = page.getByRole('main');
      await verifyCopiedCitation(page, main, decision.citationUri);
      for (const destination of [ballot.path, policyPath]) {
        await main.locator(`a[href="${destination}"]`).click();
        await expect(page).toHaveURL(new URL(destination, origin).href);
        await expect(main.getByRole('heading', { name: destination === policyPath ? 'Cooperative voting policy' : 'Decision recorded', exact: true })).toBeVisible();
        const reopened = await page.goto(decision.path);
        expect(reopened?.status()).toBe(200);
      }
    },
  },
  { state: 'decision-totals-after-rename', role: 'authorized member', path: decision.path,
    mockup: { 1440: `${folder}/historic-decision-totals.png`, 390: `${folder}/historic-decision-totals-mobile.png` },
    async check(page) {
      await checkDecision(page);
      const disclosure = page.getByText('See vote totals', { exact: true });
      await disclosure.press('Enter');
      await expect(totals(page)).toBeVisible();
      await expect(page.getByText('100% weighted approval', { exact: true })).toBeVisible();
      for (const { name, eligible } of sample) {
        await expect(totals(page).getByRole('listitem').filter({ hasText: name })).toContainText(`${eligible / 2} approve · 0 reject · 0 abstain`);
      }
      await disclosure.blur();
      await page.evaluate(() => window.scrollTo(0, 0));
    },
    async after(page) {
      await page.getByText('See vote totals', { exact: true }).click();
      await expect(totals(page)).toBeHidden();
    },
  },
  { state: 'decision-hidden', role: 'verified applicant', path: decision.path, status: 404,
    async check(page) {
      await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
      expect((await page.request.get(endpoint)).status()).toBe(403);
    },
  },
];
const states = await withReferenceTime(decidedAt, () => verify({ slug, variant: 'riverbend-decision', desktopContext: true, mobileHeight: 854, cases,
  authenticate: (page, destination, role) => signInRiverbend(page, destination, people[role]),
}));
const entry = (await readCatalog()).find(item => item.id === slug);
const screens = entry.screens.filter(({ file }) => file.startsWith(folder + '/'));
const exceptions = JSON.parse(await readFile('tests/visual/exceptions.json', 'utf8'));
const report = evaluatePage({ ...entry, screens }, states, true, exceptions);
await writeReport([report]);
if (!report.closes) process.exitCode = 1;
