import assert from 'node:assert/strict';
import { chromium, expect, type Browser } from '@playwright/test';
import { apiEndpoint } from '../../packages/ui/src/site/api-client.ts';
import { expandPath } from '@fractalsynapse/treeseed/web/paths';
import { sessionCommands } from './browser/session-commands.ts';
import { signIn } from './browser/sign-in.ts';
import { origin } from './live-clients.ts';

type Records = { ballotId: string; receiptId: string; decisionId: string };
type Stage = 'released' | 'upgraded' | 'restored';
type Reader = Awaited<ReturnType<typeof sessionCommands>>;

async function session(browser: Browser, actor: 'operator' | 'employee' | 'supplier') {
  const page = await browser.newPage({ baseURL: origin.href });
  await signIn(page, '/work/account', actor);
  return sessionCommands(page);
}

export async function recordReleasedGovernance(setBindingMode: (ballotId: string) => Promise<unknown>): Promise<Records> {
  const browser = await chromium.launch();
  try {
    const operator = await session(browser, 'operator');
    const author = await session(browser, 'employee');
    const supplier = await session(browser, 'supplier');
    const documentId = 'doc_supplier_onboarding';
    const { effectiveVersion: base } = await author.read('getDocument', { documentId });
    const candidate = await author.write('createDocumentVersion', {
      baseVersionId: base.id, title: base.title, summary: 'Confirm that the applicant received the checklist.',
      bodyMarkdown: `${base.bodyMarkdown}\n\n## Application acknowledgment\n\nConfirm that the applicant received the checklist.`,
      links: base.links.map(({ relation, target }: { relation: string; target: object }) => ({ relation, target })),
    }, { documentId }, 201);
    const candidateVersionId = candidate.id;
    const proposal = await author.write('createProposal', {
      documentId, baseVersionId: base.id, candidateVersionId, title: 'Confirm supplier checklist delivery',
      rationale: 'Give suppliers a clear acknowledgment when they start onboarding.',
    }, {}, 201);
    const proposalParams = { proposalId: proposal.id };
    const submitted = await author.write('sendProposalForReview', { candidateVersionId, expectedRevision: proposal.revision }, proposalParams);
    await operator.write('openDeliberation', { candidateVersionId, expectedRevision: submitted.revision }, proposalParams);
    const { policy } = await operator.read('previewBallot', proposalParams, new URLSearchParams({ candidateVersionId }));
    const opensAt = new Date().toISOString();
    const closesAt = new Date(Date.now() + 8000).toISOString();
    const ballot = await operator.write('openBallot', {
      candidateVersionId, policyVersionId: policy.id, opensAt, closesAt,
      ...(policy.rules.effectiveTiming === 'scheduled_in_ballot' && { effectiveAtIfAdopted: closesAt }),
    }, proposalParams, 201);
    const ballotParams = { ballotId: ballot.id };
    // The released fixture creates sandbox ballots. Only the disposable ballot's mode is staged.
    await setBindingMode(ballot.id);
    const { slots } = await supplier.read('getBallot', ballotParams);
    const slot = slots.find(({ state, class: chamber }: { state: string; class: string }) => state === 'eligible' && chamber === 'supplier');
    assert.ok(slot, 'The released Platfolio representative has an eligible supplier slot.');
    const receipt = await supplier.write('castVote', { participationId: slot.id, candidateVersionId, choice: 'approve' }, ballotParams);
    await expect.poll(async () => (await operator.read('getBallot', ballotParams)).ballot.state, { timeout: 15000 }).toBe('closed');
    const decision = await operator.write('finalizeBallot', { candidateVersionId, policyVersionId: policy.id }, ballotParams);
    assert.equal(decision.mode, 'binding');
    assert.equal(decision.outcome, 'no_quorum');
    return { ballotId: ballot.id, receiptId: receipt.id, decisionId: decision.id };
  } finally { await browser.close(); }
}

async function openExactPage(reader: Reader, path: string, bookmarkOrigin = origin.origin) {
  assert.equal((await reader.page.goto(new URL(path, bookmarkOrigin).href))?.status(), 200, path);
  assert.equal(reader.page.url(), new URL(path, origin).href);
}

export async function readReleasedGovernance({ ballotId, receiptId, decisionId }: Records, stage: Stage, bookmarkOrigin?: string) {
  const browser = await chromium.launch();
  try {
    const operator = await session(browser, 'operator');
    const supplier = await session(browser, 'supplier');
    const { ballot, candidate, policy: { chamberLabels, ...policy }, policyEditionNumber } = await operator.read('getBallot', { ballotId });
    const { classTallies, documentTitle, ...decision } = await operator.read('getDecision', { decisionId });
    const { chamberName, class: receiptClass, ...receipt } = await supplier.read('getVoteReceipt', { ballotId, receiptId });
    assert.equal(ballot.state, 'finalized');
    assert.equal(ballot.candidateVersionId, candidate.id);
    assert.equal(ballot.policyVersionId, policy.id);
    assert.equal(decision.ballotId, ballot.id);
    assert.equal(decision.policyVersionId, policy.id);
    assert.equal(decision.candidateVersionId, candidate.id);
    assert.equal(receipt.ballotId, ballot.id);
    assert.equal(receipt.candidateVersionId, candidate.id);
    assert.equal(Object.hasOwn(receipt, 'choice'), false);
    assert.ok(classTallies.length > 0);
    if (stage === 'upgraded') {
      assert.equal(documentTitle, candidate.title);
      assert.equal(receiptClass, 'supplier');
      assert.equal(chamberName, 'Supplier chamber');
      assert.ok(chamberLabels.some(({ class: capacity, name }: { class: string; name: string }) => capacity === 'supplier' && name === chamberName));
    }

    const receiptApi = expandPath(apiEndpoint('getVoteReceipt'), { ballotId, receiptId });
    assert.equal((await operator.page.request.get(receiptApi)).status(), 404);
    if (bookmarkOrigin) {
      const rejected = await operator.page.goto(new URL(receipt.path, bookmarkOrigin).href);
      assert.equal(rejected?.status(), 404);
      assert.equal(new URL(operator.page.url()).origin, origin.origin);
      await expect(operator.page.getByRole('heading', { name: 'Vote receipt', exact: true })).toHaveCount(0);
    }
    await openExactPage(supplier, receipt.path, bookmarkOrigin);
    await expect(supplier.page.getByRole('heading', { name: 'Vote receipt', exact: true })).toBeVisible();
    await expect(supplier.page.getByRole('link', { name: 'Return to ballot' })).toHaveAttribute('href', ballot.path);
    await openExactPage(supplier, ballot.path, bookmarkOrigin);
    await openExactPage(operator, decision.path, bookmarkOrigin);
    await expect(operator.page.getByRole('link', { name: 'View the finalized ballot' })).toHaveAttribute('href', ballot.path);
    await expect(operator.page.getByRole('link', { name: `Read pinned policy v${policyEditionNumber}` })).toHaveAttribute('href', policy.path);
    await openExactPage(operator, candidate.path, bookmarkOrigin);
    await openExactPage(operator, policy.path, bookmarkOrigin);
    // Compare the shared evidence after checking the fields added by the approved upgrade.
    const tallies = classTallies.map(({ chamberName: _label, ...tally }: Record<string, unknown>) => tally);
    return { ballot, candidate, policy, policyEditionNumber, tallies, decision, receipt };
  } finally { await browser.close(); }
}
