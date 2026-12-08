import { chromium, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { artifacts } from '../session.mjs';
import { withProfileNames } from '../profile-names.ts';
import { withReferenceTime } from '../reference-time.mjs';
import { clearUnreadFixture, showThreeUnread } from '../notice-count-fixture.mjs';
import { recordBindingDecision } from './decision-fixtures.mjs';
import { proposalFixture, session } from './governance-fixture.mjs';
import { stageReviewElectorate, clearReviewElectorate } from './proposal-review-electorate.mjs';
import { stageReviewStrategies, clearReviewStrategies, supplierStrategyCopies } from './proposal-review-strategies.mjs';
import { standardFinalizationVotes } from './finalization-votes.mjs';
import { paintWorkspaceAtReferenceWidths, verify } from './screen.mjs';

const refs = 'docs/mockups/work/governance/decisions/dec_supplier_onboarding_v4';
const mock = (wide, compact = wide + '-mobile') => ({ 1440: `${refs}/${wide}.png`, 390: `${refs}/${compact}.png` });
const panel = page => page.getByRole('region', { name: 'Recorded outcome' });
const timeline = {
  opensAt: '2026-12-04T14:00:00Z', votesAt: '2026-12-04T15:20:00Z',
  closesAt: '2026-12-15T22:00:00Z', decidedAt: '2026-12-15T22:10:00Z', effectiveAt: '2026-12-18T14:00:00Z',
};
const outcomes = {
  adopted: { state: 'adopted', status: 'Adopted', score: '72.5%', votesByChamber: standardFinalizationVotes, role: 'operator', mockup: mock('index', 'mobile') },
  rejected: { state: 'rejected', status: 'Rejected', score: '50.0%', role: 'supplier', mockup: mock('rejected'),
    votesByChamber: { ...standardFinalizationVotes, supplier: [7, 9, 2], customer: [5, 5, 1], investor: [2, 2, 1] } },
  no_quorum: { state: 'no-quorum', status: 'No quorum', role: 'supplier', mockup: mock('no-quorum'),
    votesByChamber: { ...standardFinalizationVotes, supplier: [7, 2, 1] } },
};
const copies = supplierStrategyCopies('visual_decision', ['electorate', ...Object.keys(outcomes)]);
const { record } = JSON.parse(await readFile(new URL(
  'proposal-fixtures-approved-014-' + process.env.TEAMSEED_AUDIT_PROJECT + '.json', artifacts('./')), 'utf8'));

async function stageDecisions() {
  const browser = await chromium.launch();
  try {
    const employee = await session(browser, 'employee');
    const operator = await session(browser, 'operator');
    const ballot = await withReferenceTime(timeline.opensAt, async () => {
      const { proposal, version } = await proposalFixture(employee, operator, { documentId: copies.electorate.documentId });
      return operator.read('previewBallot', { proposalId: proposal.id }, new URLSearchParams({ candidateVersionId: version.id }));
    });
    stageReviewElectorate(ballot.electorate.classes, '2026-12-02T18:00:00Z');
    const fixtures = {};
    for (const [outcome, { votesByChamber }] of Object.entries(outcomes)) {
      fixtures[outcome] = await recordBindingDecision({
        operator, members: [employee], outcome, documentId: copies[outcome].documentId, timeline, votesByChamber,
      });
      expect(fixtures[outcome].version.number).toBe(4);
    }
    return fixtures;
  } finally {
    await browser.close();
  }
}

try {
  stageReviewStrategies(record, copies);
  const fixtures = await stageDecisions();
  for (const person of ['governance-operator', 'supplier-delegate']) {
    showThreeUnread(person, record.base.documentId, record.base.id);
  }
  const cases = Object.entries(outcomes).map(([outcome, { state, role, status, score, mockup, votesByChamber }]) => {
    const { decision, version, ballot, proposal } = fixtures[outcome];
    const adopted = outcome === 'adopted';
    const governingPath = `/work/knowledge/${copies[outcome].documentId}/versions/${copies[outcome].baseVersionId}`;
    return { state, role, path: decision.path, mockup, viewportCapture: true, prepareImage: paintWorkspaceAtReferenceWidths, async check(page) {
      await expect(page.getByRole('heading', { name: 'Supplier onboarding decision', level: 1 })).toBeVisible();
      await expect(page.getByText(status, { exact: true })).toBeVisible();
      await expect(page.getByText(/Decided Dec 15, 2026/)).toContainText('Strategy revision');
      const details = page.getByRole('region', { name: 'Decision record' });
      await expect(details.getByRole('link', { name: adopted ? 'Adopted strategy · v4' : 'Candidate v4' })).toHaveAttribute('href', version.path);
      const changes = details.getByRole('link', { name: /Proposal and changes/i });
      await expect(changes).toHaveAttribute('href', `${proposal.path}?candidateVersionId=${version.id}`);
      await expect(details.getByRole('link', { name: 'View the finalized ballot' })).toHaveAttribute('href', ballot.path);
      await expect(details.getByRole('link', { name: 'Read pinned policy v1' })).toHaveAttribute('href',
        '/work/knowledge/doc_cooperative_voting_policy/versions/ver_cooperative_voting_policy_1');
      const results = page.getByRole('region', { name: 'Vote result' });
      await expect(results).toContainText('Cooperative voting policy · Version 1 · Aggregate results');
      if (score) await expect(results.getByText(score, { exact: true })).toBeVisible();
      else await expect(results).toContainText('Quorum missed in Supplier.');
      for (const [chamber, [approve, reject, abstain]] of Object.entries(votesByChamber)) {
        const row = results.getByRole('listitem').filter({ has: page.getByRole('heading', { name: new RegExp(`^${chamber}$`, 'i') }) });
        await expect(row).toContainText(`${approve} approve · ${reject} reject · ${abstain} abstain`);
      }
      if (adopted) {
        await expect(panel(page).getByRole('heading')).toHaveText('Version 4 takes effect Dec 18');
        await expect(panel(page).getByRole('link', { name: 'Version 3', exact: true })).toHaveAttribute('href', governingPath);
        await expect(panel(page).getByRole('link', { name: 'Preview public edition' })).toHaveAttribute('href',
          '/work/admin/publications?' + new URLSearchParams({ kind: 'document', documentId: decision.documentId, versionId: version.id }));
        await expect(details.getByRole('link', { name: 'Preview public decision' })).toHaveAttribute('href',
          '/work/admin/publications?' + new URLSearchParams({ kind: 'decision', decisionId: decision.id }));
      } else {
        await expect(panel(page).getByRole('link', { name: 'Read version 3 in force' })).toHaveAttribute('href', governingPath);
        await expect(details.getByRole('link', { name: 'Preview public decision' })).toHaveCount(0);
        await expect(panel(page)).toContainText(outcome === 'rejected' ? 'fell below the 60% threshold' : 'Supplier chamber fell short of quorum');
      }
    }, async after(page) {
      await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
      await page.getByRole('button', { name: 'Copy decision citation' }).click();
      await expect(page.getByText('Citation copied.', { exact: true })).toBeVisible();
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(decision.citationUri);
    } };
  });
  const adopted = fixtures.adopted.decision;
  await withReferenceTime('2026-12-16T17:00:00Z', () => withProfileNames({
    'governance-operator': 'Jordan Rivera', 'supplier-delegate': 'Avery Chen',
  }, () => verify({ slug: 'decision', variant: 'catalog', cases: [
    ...cases,
    { state: 'read-only', role: 'supplier', path: adopted.path, async check(page) {
      await expect(panel(page).getByRole('link', { name: 'Preview public edition' })).toHaveCount(0);
      await expect(page.getByRole('link', { name: 'Preview public decision' })).toHaveCount(0);
      await expect(panel(page).getByRole('link', { name: 'Read version 3 in force' })).toBeVisible();
    } },
    { state: 'unauthorized', role: 'applicant', path: adopted.path, status: 404, async check(page) {
      await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
      await expect(page.getByRole('region', { name: 'Vote result' })).toHaveCount(0);
    } },
  ], desktopChromium: true, partialRaster: false, desktop: [1440, 1250], mobileHeight: 2400 })));
} finally {
  clearReviewStrategies(copies);
  clearReviewElectorate();
  clearUnreadFixture();
}
