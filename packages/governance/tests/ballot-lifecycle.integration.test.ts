import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import type { Principal } from '../../access/src/principal.ts';
import { readBooks, type DocumentType, type EditionContent } from '../../knowledge/src/books.ts';
import { createBook, createEdition } from '../../knowledge/tests/document-writes-fixture.ts';
import { supplierFixture } from '../../../tests/fixtures/supplier-onboarding.ts';
import { createTestPool, publishing } from '../../runtime/tests/selected-test-database.ts';
import { createPublicationPreview, publishEdition } from '../../publication/tests/publication-workflow-fixture.ts';
import { openPublicRecord } from '../../publication/tests/public-export-fixture.ts';
import { getBallot } from '../src/ballot-detail.ts';
import { formerRepresentativeReceipts } from '../src/former-representative-receipts.ts';
import { finalizeBallot } from '../src/ballot-finalization.ts';
import { castVote, getVoteReceipt } from '../src/ballot-participation.ts';
import { previewBallot } from '../src/ballot-preparation.ts';
import { ballotParticipationPresent, listBallots } from '../src/ballot-records.ts';
import { cancelBallot, openBallot } from '../src/ballot-writes.ts';
import { getDecision, listDecisions } from '../src/decision-records.ts';
import { createProposal, reviewProposal } from '../src/proposal-writes.ts';
import { getVotingPolicy } from '../src/voting-policy.ts';

test('former representatives get the latest readable receipt for the exact holding at its recorded end', async () => {
  const scenario = await votingScenario();
  const { pool, operator, policy, member, afterOpen, before, closing } = scenario;
  const voter = member('multi-member');
  const holding = `supplier_membership_${operator.workspaceId}`;
  try {
    const receipts = [];
    for (const [index, title] of ['Earlier supplier ballot', 'Later supplier ballot'].entries()) {
      const proposal = await scenario.propose(title);
      const ballot = await openBallot(publishing, pool, operator, proposal.id, scenario.input(proposal.candidateVersionId, policy.id), randomUUID(), before);
      const detail = await getBallot(publishing, pool, voter, ballot.id, afterOpen);
      const slot = detail.slots.find(({ class: chamber }) => chamber === 'supplier');
      assert.ok(slot);
      const vote = await castVote(publishing, pool, voter, ballot.id, { candidateVersionId: ballot.candidateVersionId, participationId: slot.id, choice: 'approve' },
        randomUUID(), new Date(afterOpen.getTime() + index + 1));
      receipts.push({ vote, candidateNumber: detail.candidate.number, documentId: detail.candidate.documentId });
    }
    const [earlier, later] = receipts;
    const endAt = (when: Date) => pool.query(`UPDATE membership_representations SET revoked_at = $3
      WHERE membership_id = $1 AND participant_id = $2`, [holding, voter.id, when]);
    const shortcuts = () => formerRepresentativeReceipts(publishing, pool, voter, [holding], closing);
    assert.equal((await shortcuts()).size, 0);
    // PostgreSQL compares the receipt and end time at their full stored precision.
    await endAt(new Date(afterOpen.getTime() + 1));
    assert.equal((await shortcuts()).get(holding)?.receiptId, earlier.vote.id);
    await endAt(closing);
    assert.deepEqual((await shortcuts()).get(holding), { ballotId: later.vote.ballotId, receiptId: later.vote.id,
      candidateNumber: later.candidateNumber, path: later.vote.path });
    await pool.query("UPDATE documents SET visibility = 'team', team_id = 'unrelated-team' WHERE id = $1", [later.documentId]);
    assert.equal((await shortcuts()).get(holding)?.receiptId, earlier.vote.id);
    await assert.rejects(getVoteReceipt(publishing, pool, voter, later.vote.ballotId, later.vote.id, closing), { status: 404 });
    assert.equal((await formerRepresentativeReceipts(publishing, pool, member('supplier-rep'), [holding], closing)).size, 0);
    assert.equal((await formerRepresentativeReceipts(publishing, pool, { ...voter, capabilities: ['ballots:cast'] }, [holding], closing)).size, 0);
  } finally { await pool.end(); }
});

test('late opening freezes eligibility, competing capacities cast once, and cancellation preserves private receipts', async () => {
  const scenario = await votingScenario();
  const { pool, operator, policy, member, opening, closing } = scenario;
  try {
    const proposal = await scenario.propose('Supplier access guide');
    const preview = await previewBallot(publishing, pool, operator, proposal.id, proposal.candidateVersionId);
    assert.equal(preview.policy.id, policy.id);
    assert.equal(preview.electorate.classes.find((item) => item.class === 'supplier')?.eligibleSlots, 1);
    const ballot = await openBallot(publishing, pool, operator, proposal.id, scenario.input(proposal.candidateVersionId, policy.id), randomUUID(), scenario.before);
    assert.equal(ballot.state, 'scheduled');
    assert.equal((await getBallot(publishing, pool, operator, ballot.id, scenario.before)).policyEditionNumber, policy.number);
    const futureRepresentative = member('late-rep');
    await addRepresentative(pool, operator.workspaceId, futureRepresentative.id, scenario.afterOpen);
    const late = await getBallot(publishing, pool, operator, ballot.id, scenario.afterOpen);
    assert.equal(late.electorate?.status, 'frozen');
    assert.equal(late.electorate?.asOf, opening.toISOString());
    assert.equal(late.electorate?.classes.find((item) => item.class === 'supplier')?.eligibleSlots, 1);
    assert.deepEqual((await getBallot(publishing, pool, futureRepresentative, ballot.id, scenario.afterOpen)).slots, []);
    const voter = member('multi-member');
    const detail = await getBallot(publishing, pool, voter, ballot.id, scenario.afterOpen);
    assert.deepEqual(detail.slots.map(({ class: chamber }) => chamber).sort(), ['customer', 'supplier']);
    assert.equal(detail.electorate, undefined);
    const inputs = detail.slots.map((slot) => ({
      key: randomUUID(), data: { candidateVersionId: ballot.candidateVersionId, participationId: slot.id, choice: 'approve' as const },
    }));
    const outcomes = await Promise.allSettled(inputs.map(({ data, key }) => castVote(publishing, pool, voter, ballot.id, data, key, scenario.afterOpen)));
    const winner = outcomes.findIndex(({ status }) => status === 'fulfilled');
    assert.equal(outcomes.filter(({ status }) => status === 'fulfilled').length, 1);
    const accepted = outcomes[winner] as PromiseFulfilledResult<Awaited<ReturnType<typeof castVote>>>;
    assert.equal('choice' in accepted.value, false);
    await assert.rejects(getVoteReceipt(publishing, pool, member('unrelated'), ballot.id, accepted.value.id, scenario.afterOpen), { status: 404 });
    const cancelled = await cancelBallot(publishing, pool, operator, ballot.id,
      { candidateVersionId: ballot.candidateVersionId, reason: 'Review verified representation.' }, randomUUID(), scenario.afterOpen);
    assert.equal(cancelled.state, 'cancelled');
    assert.equal((await getBallot(publishing, pool, voter, ballot.id, closing)).policyEditionNumber, policy.number);
    const { key, data } = inputs[winner];
    assert.deepEqual(await castVote(publishing, pool, voter, ballot.id, data, key, closing), accepted.value);
    await assert.rejects(castVote(publishing, pool, voter, ballot.id, data, randomUUID(), closing), { status: 409 });
    assert.deepEqual(await getVoteReceipt(publishing, pool, voter, ballot.id, accepted.value.id, closing), accepted.value);
    assert.equal(await ballotParticipationPresent(publishing, pool, operator.workspaceId, [voter.id]), true);
    assert.equal(await ballotParticipationPresent(publishing, pool, operator.workspaceId, [futureRepresentative.id]), false);
    assert.equal(await ballotParticipationPresent(publishing, pool, 'another-workspace', [voter.id]), false);
    assert.equal((await listBallots(publishing, pool, operator, { state: 'cancelled' }, closing)).items[0].id, ballot.id);
  } finally { await pool.end(); }
});

test('a policy amendment pins the old rule and an isolated binding adoption changes only future ballots', async () => {
  const scenario = await votingScenario();
  const { pool, operator, policy, member, closing, effectiveAt } = scenario;
  try {
    const rules = scenario.rules;
    assert.equal(rules.aggregation.method, 'weighted_class_share');
    const unrelated = await scenario.seedBook('Standalone policy book', 'policy', { votingRules: rules });
    await assert.rejects(getVotingPolicy(publishing, pool, operator, unrelated.id, scenario.before), { status: 404 });
    const amended = { ...rules, aggregation: { ...rules.aggregation, approval: { ...rules.aggregation.approval, basisPoints: 6500 } } };
    const amendment = await scenario.propose('Cooperative voting policy amendment', { id: policy.documentId, base: policy.id, rules: amended });
    await assert.rejects(openBallot(publishing, pool, operator, amendment.id, scenario.input(amendment.candidateVersionId, amendment.candidateVersionId),
      randomUUID(), scenario.before), { status: 409, code: 'version_conflict' });
    const ballot = await openBallot(publishing, pool, operator, amendment.id, scenario.input(amendment.candidateVersionId, policy.id), randomUUID(), scenario.before);
    // Only the isolated test sets a fixture ballot to binding. The web gateway always creates sandbox ballots.
    await pool.query("UPDATE ballots SET mode = 'binding' WHERE id = $1", [ballot.id]);
    await approveAll(scenario, ballot);
    const latest = await getBallot(publishing, pool, operator, ballot.id, closing);
    assert.equal(latest.finalizationPreview?.outcome, 'adopted');
    const intent = { candidateVersionId: ballot.candidateVersionId, policyVersionId: ballot.policyVersionId };
    const key = randomUUID();
    const decision = await finalizeBallot(publishing, pool, operator, ballot.id, intent, key, closing);
    assert.equal(decision.adoptedVersionId, amendment.candidateVersionId);
    assert.equal(decision.effectiveAt, effectiveAt.toISOString());
    assert.deepEqual(await finalizeBallot(publishing, pool, operator, ballot.id, intent, key, closing), decision);
    const previous = await getVotingPolicy(publishing, pool, operator, policy.id, closing);
    assert.equal(previous.state, 'effective');
    assert.equal((await getVotingPolicy(publishing, pool, operator, policy.id, effectiveAt)).state, 'historical');
    const archived = await getBallot(publishing, pool, member('employee-member'), ballot.id, effectiveAt);
    assert.equal(archived.policy.id, policy.id);
    assert.equal(archived.policy.path, previous.path);
    assert.equal(archived.policyEditionNumber, policy.number);
    const books = await readBooks(publishing, pool, operator, effectiveAt);
    assert.equal(books.effective(policy.documentId)?.id, amendment.candidateVersionId);
    const subsequent = await scenario.propose('Follow-up document');
    assert.equal((await previewBallot(publishing, pool, operator, subsequent.id, subsequent.candidateVersionId, effectiveAt)).policy.id, amendment.candidateVersionId);
    const nextClose = new Date(effectiveAt.getTime() + 60_000).toISOString();
    const next = await openBallot(publishing, pool, operator, subsequent.id, {
      ...scenario.input(subsequent.candidateVersionId, amendment.candidateVersionId),
      opensAt: effectiveAt.toISOString(),
      closesAt: nextClose,
      effectiveAtIfAdopted: nextClose,
    }, randomUUID(), effectiveAt);
    assert.equal((await getBallot(publishing, pool, operator, next.id, effectiveAt)).policyEditionNumber, policy.number + 1);
    assert.equal((await listDecisions(publishing, pool, operator, { documentId: policy.documentId }, effectiveAt)).items[0].id, decision.id);
    assert.equal((await getDecision(publishing, pool, operator, decision.id)).citationUri, `teamseed://decisions/${decision.id}`);
  } finally { await pool.end(); }
});

test('a sandbox decision records the tally under its pinned rule and leaves the supplier target in force', async () => {
  const scenario = await votingScenario();
  const { pool, operator, policy, closing } = scenario;
  try {
    const objective = await scenario.seedBook('Supplier participation', 'objective');
    const goal = await scenario.seedBook('Improve supplier participation', 'goal', { successCriterion: 'Review applications promptly.',
      links: [{ relation: 'serves_objective', target: { type: 'document', id: objective.documentId, versionId: objective.id } }] });
    const links = [{ relation: 'serves_goal', target: { type: 'document', id: goal.documentId, versionId: goal.id } }];
    const body = '# Supplier onboarding\n\nReview applications within 15 business days.';
    const strategy = await scenario.seedBook('Supplier onboarding', 'strategy', { bodyMarkdown: body, links });
    const revision = await scenario.propose('Supplier onboarding v4', { id: strategy.documentId, base: strategy.id,
      bodyMarkdown: body.replace('15 business days', '10 business days'), links });
    const ballot = await openBallot(publishing, pool, operator, revision.id, scenario.input(revision.candidateVersionId, policy.id), randomUUID(), scenario.before);
    await approveAll(scenario, ballot);
    const result = await finalizeBallot(publishing, pool, operator, ballot.id,
      { candidateVersionId: ballot.candidateVersionId, policyVersionId: ballot.policyVersionId }, randomUUID(), closing);
    assert.equal(result.outcome, 'adopted');
    assert.equal(result.mode, 'sandbox');
    assert.equal(result.effectiveAt, null);
    assert.equal(result.adoptedVersionId, null);
    const governing = (await readBooks(publishing, pool, operator, scenario.effectiveAt)).effective(strategy.documentId);
    assert.equal(governing?.id, strategy.id);
    assert.match(governing!.content.bodyMarkdown, /15 business days/);

    const candidateVersionId = revision.candidateVersionId;
    const request = await createProposal(publishing, pool, operator, { title: 'Binding fixture for supplier onboarding v4', rationale: 'Verify the effective transition.',
      documentId: strategy.documentId, baseVersionId: strategy.id, candidateVersionId }, randomUUID());
    const reviewed = await reviewProposal(publishing, pool, operator, request.id, { operation: 'sendProposalForReview',
      input: { candidateVersionId, expectedRevision: request.revision } }, randomUUID());
    await reviewProposal(publishing, pool, operator, request.id, { operation: 'openDeliberation',
      input: { candidateVersionId, expectedRevision: reviewed.revision } }, randomUUID());
    const afterOpen = new Date(closing.getTime() + 1_001);
    const secondClose = new Date(closing.getTime() + 60_000);
    const effective = new Date(secondClose.getTime() + 60_000);
    const binding = await openBallot(publishing, pool, operator, request.id, { candidateVersionId, policyVersionId: policy.id,
      opensAt: new Date(closing.getTime() + 1_000).toISOString(), closesAt: secondClose.toISOString(),
      effectiveAtIfAdopted: effective.toISOString() }, randomUUID(), closing);
    await pool.query("UPDATE ballots SET mode = 'binding' WHERE id = $1", [binding.id]);
    await approveAll({ ...scenario, afterOpen }, binding);
    const adopted = await finalizeBallot(publishing, pool, operator, binding.id, {
      candidateVersionId, policyVersionId: binding.policyVersionId,
    }, randomUUID(), secondClose);
    assert.equal(adopted.adoptedVersionId, candidateVersionId);
    const justBefore = (await readBooks(publishing, pool, operator, new Date(effective.getTime() - 1))).effective(strategy.documentId);
    const inForce = (await readBooks(publishing, pool, operator, effective)).effective(strategy.documentId);
    assert.equal(justBefore?.id, strategy.id);
    assert.equal(inForce?.id, candidateVersionId);
    assert.match(inForce!.content.bodyMarkdown, /10 business days/);
    const recent = await listDecisions(publishing, pool, operator, { documentId: strategy.documentId, limit: 1 }, effective);
    assert.equal(recent.items[0].id, adopted.id);
    assert.ok(recent.nextCursor);
    const earlier = await listDecisions(publishing, pool, operator, { documentId: strategy.documentId, limit: 1, cursor: recent.nextCursor }, effective);
    assert.equal(earlier.items[0].id, result.id);
    assert.equal(earlier.nextCursor, null);
    await assert.rejects(listDecisions(publishing, pool, operator, { limit: 1, cursor: recent.nextCursor }, effective), { status: 400 });
    const ballotPage = await listBallots(publishing, pool, operator, { state: 'finalized', limit: 1 }, effective);
    assert.equal(ballotPage.items[0].id, binding.id);
    assert.ok(ballotPage.nextCursor);
    assert.equal((await listBallots(publishing, pool, operator, { state: 'finalized', limit: 1, cursor: ballotPage.nextCursor }, effective)).items[0].id, ballot.id);

    operator.capabilities.push('publication:manage');
    const sandbox = await createPublicationPreview(publishing, pool, operator, { source: { kind: 'decision', decisionId: result.id }, slug: 'supplier-sandbox' }, randomUUID(), effective);
    assert.match(sandbox.blockers.join(' '), /sandbox/);
    const decisionPreview = await createPublicationPreview(publishing, pool, operator, { source: { kind: 'decision', decisionId: adopted.id }, slug: 'supplier-decision' }, randomUUID(), effective);
    assert.equal(decisionPreview.canPublish, true);
    assert.equal(decisionPreview.edition.editionNumber, null);
    assert.deepEqual(decisionPreview.edition.links, []);
    const publicDecision = await publishEdition(publishing, pool, operator, decisionPreview.id, { digest: decisionPreview.digest }, randomUUID(), effective);
    assert.equal(publicDecision.edition.versionId, null);
    assert.equal(publicDecision.edition.editionNumber, null);
    assert.ok(publicDecision.edition.bodyMarkdown.startsWith(
      `## Outcome\n\nAcceptance cooperative adopted ${inForce!.content.title} version ${inForce!.number} on `));
    assert.match(publicDecision.edition.bodyMarkdown, /## Effective date\n\nThe adopted edition took effect on /);
    assert.doesNotMatch(publicDecision.edition.bodyMarkdown, /classTallies|employee-member|multi-member/);
    const document = await createPublicationPreview(publishing, pool, operator, { source: { kind: 'document', documentId: strategy.documentId, versionId: candidateVersionId },
      slug: 'supplier-onboarding' }, randomUUID(), effective);
    const publicDocument = await publishEdition(publishing, pool, operator, document.id, { digest: document.digest }, randomUUID(), effective);
    assert.equal((await openPublicRecord(publishing, pool, operator.workspaceId, 'supplier-decision')).links[0].path, publicDocument.edition.editionPath);
  } finally { await pool.end(); }
});

test('rejection and stale binding confirmation leave the governing edition intact', async () => {
  const scenario = await votingScenario();
  const { pool, operator, policy, closing, afterOpen } = scenario;
  try {
    const guide = await scenario.seedBook('Existing guide', 'guide');
    const first = await scenario.propose('Rejected amendment', { id: guide.documentId, base: guide.id });
    const opened = await openBallot(publishing, pool, operator, first.id, scenario.input(first.candidateVersionId, policy.id), randomUUID(), scenario.before);
    await pool.query("UPDATE ballots SET mode = 'binding' WHERE id = $1", [opened.id]);
    await approveAll(scenario, opened, 'reject');
    const rejected = await finalizeBallot(publishing, pool, operator, opened.id, { candidateVersionId: first.candidateVersionId, policyVersionId: policy.id },
      randomUUID(), closing);
    assert.equal(rejected.outcome, 'rejected');
    assert.equal(rejected.adoptedVersionId, null);
    assert.equal((await readBooks(publishing, pool, operator, closing)).effective(guide.documentId)?.id, guide.id);

    const second = await scenario.propose('Candidate with a displaced base', { id: guide.documentId, base: guide.id });
    const other = await scenario.propose('Intervening edition', { id: guide.documentId, base: guide.id });
    const contested = await openBallot(publishing, pool, operator, second.id, scenario.input(second.candidateVersionId, policy.id), randomUUID(), scenario.before);
    await pool.query("UPDATE ballots SET mode = 'binding' WHERE id = $1", [contested.id]);
    await approveAll(scenario, contested);
    await pool.query('WITH fixture(document_id,version_id,decision_id,effective_at) AS (VALUES ($1,$2,$3,$4)), pinned AS (INSERT INTO effective_editions (document_id, version_id, effective_at) SELECT document_id::text, version_id::text, effective_at::timestamptz FROM fixture ON CONFLICT(version_id) DO NOTHING RETURNING version_id) INSERT INTO edition_effective_evidence (version_id, decision_id) SELECT pinned.version_id, fixture.decision_id::text FROM pinned JOIN fixture ON fixture.version_id=pinned.version_id WHERE fixture.decision_id IS NOT NULL ON CONFLICT(version_id) DO NOTHING',
      [guide.documentId, other.candidateVersionId, `fixture_${randomUUID()}`, afterOpen]);
    await assert.rejects(finalizeBallot(publishing, pool, operator, contested.id, {
      candidateVersionId: second.candidateVersionId, policyVersionId: policy.id,
    }, randomUUID(), closing), { status: 409, code: 'version_conflict' });
    assert.equal((await readBooks(publishing, pool, operator, closing)).effective(guide.documentId)?.id, other.candidateVersionId);
    assert.equal((await listDecisions(publishing, pool, operator, { documentId: guide.documentId }, closing)).items.length, 1);
  } finally { await pool.end(); }
});

type Pool = Awaited<ReturnType<typeof createTestPool>>;

async function addRepresentative(pool: Pool, workspace: string, identity: string, since: Date) {
  const organization = `supplier_${workspace}`;
  await pool.query("INSERT INTO verified_organization_roles (organization_id, participant_id, evidence_ref, verified_at, verified_source) VALUES ($1,$2,$3,$4,'platfolio')",
    [organization, identity, 'verified fixture', since]);
  await pool.query(`INSERT INTO membership_representations (id, membership_id, organization_id, participant_id, created_by, reason, created_at)
    VALUES ($1,$2,$3,$4,'fixture','Verified fixture',$5)`, [randomUUID(), `supplier_membership_${workspace}`, organization, identity, since]);
}

async function votingScenario() {
  if (process.env.TEAMSEED_ISOLATED_ACCEPTANCE !== '1') throw new Error('Run in the isolated Compose project.');
  const pool = await createTestPool();
  const workspace = `fixture_${randomUUID()}`;
  const member = (id: string): Principal => ({ id, kind: 'human', workspaceId: workspace, teamIds: [],
    capabilities: ['knowledge:read', 'proposals:read', 'ballots:read', 'ballots:cast', 'decisions:read'] });
  const operator = member('test-operator');
  operator.capabilities.push('knowledge:draft', 'proposals:draft', 'proposals:submit', 'proposals:review', 'ballots:manage', 'ballots:finalize', 'policies:read');
  const rules = supplierFixture().documents.votingPolicy.rules;
  const settledAt = new Date(Date.now() - 86_400_000);
  const before = new Date(Date.now() + 60_000);
  const opening = new Date(before.getTime() + 60_000);
  const afterOpen = new Date(opening.getTime() + 1_000);
  const closing = new Date(opening.getTime() + 120_000);
  const effectiveAt = new Date(closing.getTime() + 60_000);
  async function seedBook(title: string, type: DocumentType, content: Partial<EditionContent> = {}) {
    const book = await createBook(publishing, pool, operator, { title, type }, randomUUID());
    const { id, number } = await createEdition(publishing, pool, operator, book.id, {
      title, baseVersionId: null, summary: title, bodyMarkdown: title, links: [], ...content,
    }, randomUUID()) as { id: string; number: number };
    await pool.query('WITH fixture(document_id,version_id,decision_id,effective_at) AS (VALUES ($1,$2,$3,$4)), pinned AS (INSERT INTO effective_editions (document_id, version_id, effective_at) SELECT document_id::text, version_id::text, effective_at::timestamptz FROM fixture ON CONFLICT(version_id) DO NOTHING RETURNING version_id) INSERT INTO edition_effective_evidence (version_id, decision_id) SELECT pinned.version_id, fixture.decision_id::text FROM pinned JOIN fixture ON fixture.version_id=pinned.version_id WHERE fixture.decision_id IS NOT NULL ON CONFLICT(version_id) DO NOTHING', [book.id, id, `fixture_${randomUUID()}`, settledAt]);
    return { documentId: book.id, id, number };
  }
  async function propose(title: string, record?: { id: string; base: string; rules?: EditionContent['votingRules'];
    bodyMarkdown?: string; links?: EditionContent['links'] }) {
    const documentId = record?.id ?? (await createBook(publishing, pool, operator, { title, type: 'guide' }, randomUUID())).id;
    const baseVersionId = record?.base ?? null;
    const { id: candidateVersionId } = await createEdition(publishing, pool, operator, documentId, {
      title, baseVersionId, summary: title, bodyMarkdown: record?.bodyMarkdown ?? title, links: record?.links ?? [],
      ...(record?.rules ? { votingRules: record.rules } : {}),
    }, randomUUID()) as { id: string };
    const proposal = await createProposal(publishing, pool, operator, { title, rationale: 'Assess the amendment', documentId, baseVersionId, candidateVersionId }, randomUUID());
    const review = await reviewProposal(publishing, pool, operator, proposal.id, { operation: 'sendProposalForReview',
      input: { candidateVersionId, expectedRevision: proposal.revision } }, randomUUID());
    return reviewProposal(publishing, pool, operator, proposal.id, { operation: 'openDeliberation',
      input: { candidateVersionId, expectedRevision: review.revision } }, randomUUID());
  }
  await pool.query(`INSERT INTO workspaces (id, name) VALUES ($1, 'Acceptance cooperative')`, [workspace]);
  await pool.query('INSERT INTO library_cursor_keys (workspace_id) VALUES ($1)', [workspace]);
  await pool.query('SELECT seed_example_chambers($1)', [workspace]);
  const policy = await seedBook('Cooperative voting policy', 'policy', { votingRules: rules });
  await pool.query('INSERT INTO cooperative_voting_policies (workspace_id, document_id) VALUES ($1,$2)', [workspace, policy.documentId]);
  const organization = `supplier_${workspace}`;
  await pool.query('INSERT INTO membership_organizations (id, workspace_id, name) VALUES ($1,$2,$3)', [organization, workspace, 'Supplier fixture']);
  for (const [chamber, identity, source] of [['employee', 'employee-member', 'employee_system'], ['supplier', 'multi-member', 'platfolio'],
    ['customer', 'multi-member', 'platfolio'], ['investor', 'investor-member', 'investor_admission']]) {
    await pool.query(`INSERT INTO memberships (id, workspace_id, participant_id, class, source, state, organization_id, effective_at)
      VALUES ($1,$2,$3,$4,$5,'active',$6,$7)`, [`${chamber}_membership_${workspace}`, workspace, identity, chamber, source, chamber === 'supplier' ? organization : null, settledAt]);
  }
  for (const identity of ['multi-member', 'supplier-rep']) await addRepresentative(pool, workspace, identity, settledAt);
  const input = (candidateVersionId: string, policyVersionId: string) => ({ candidateVersionId, policyVersionId,
    opensAt: opening.toISOString(), closesAt: closing.toISOString(), effectiveAtIfAdopted: effectiveAt.toISOString() });
  return { pool, operator, policy, rules, member, before, opening, afterOpen, closing, effectiveAt, seedBook, propose, input };
}

async function approveAll(scenario: Awaited<ReturnType<typeof votingScenario>>, ballot: Awaited<ReturnType<typeof openBallot>>,
  choice: 'approve' | 'reject' = 'approve') {
  for (const identity of ['employee-member', 'multi-member', 'supplier-rep', 'investor-member']) {
    const actor = scenario.member(identity);
    const detail = await getBallot(publishing, scenario.pool, actor, ballot.id, scenario.afterOpen);
    const slot = detail.slots.find(({ state, class: chamber }) => state === 'eligible' && (identity !== 'multi-member' || chamber === 'customer'));
    assert.ok(slot);
    await castVote(publishing, scenario.pool, actor, ballot.id, { candidateVersionId: ballot.candidateVersionId, participationId: slot.id, choice },
      randomUUID(), scenario.afterOpen);
  }
}

test('a lazily opened ballot keeps its opening chamber name while its policy keeps its saved name', async () => {
  const { getManagedChamber, updateChamber } = await import('../../access/src/membership/chamber-registry.ts');
  const scenario = await votingScenario();
  const { pool, operator, policy, propose, input, before, opening, afterOpen, closing, member } = scenario;
  operator.capabilities.push('authority:admin');
  try {
    const proposal = await propose('Opening labels test');
    const ballot = await openBallot(publishing, pool, operator, proposal.id, input(proposal.candidateVersionId!, policy.id), randomUUID(), before);
    const original = await getManagedChamber(publishing, pool, operator, 'chamber_supplier', before);
    await updateChamber(publishing, pool, operator, original.id, { name: 'Opening suppliers', expectedRevision: original.revision }, randomUUID(),
      new Date(opening.getTime() - 500));
    await updateChamber(publishing, pool, operator, original.id, { name: 'Current suppliers', expectedRevision: original.revision + 1 }, randomUUID(),
      new Date(opening.getTime() + 500));
    const detail = await getBallot(publishing, pool, operator, ballot.id, afterOpen);
    assert.equal(detail.policy.chamberLabels?.find(entry => entry.class === 'supplier')?.name, 'Supplier chamber');
    assert.equal(detail.electorate?.classes.find(entry => entry.class === 'supplier')?.chamberName, 'Opening suppliers');
    const voter = member('supplier-rep');
    const eligible = (await getBallot(publishing, pool, voter, ballot.id, afterOpen)).slots.find(slot => slot.class === 'supplier');
    assert.ok(eligible);
    const result = await castVote(publishing, pool, voter, ballot.id, { candidateVersionId: ballot.candidateVersionId,
      participationId: eligible.id, choice: 'approve' }, randomUUID(), afterOpen);
    assert.equal(result.chamberName, 'Opening suppliers');
    assert.equal((await getVoteReceipt(publishing, pool, voter, ballot.id, result.id, closing)).chamberName, 'Opening suppliers');
    const decision = await finalizeBallot(publishing, pool, operator, ballot.id, {
      candidateVersionId: ballot.candidateVersionId, policyVersionId: ballot.policyVersionId,
    }, randomUUID(), closing);
    assert.equal(decision.classTallies?.find(entry => entry.class === 'supplier')?.chamberName, 'Opening suppliers');
  } finally { await pool.end(); }
});

test('a recorded binding decision authorizes only its attested admission outcome', async () => {
  const { createChamber } = await import('../../access/src/membership/chamber-registry.ts');
  const { recordMembershipAdmissionEvidence } = await import('../../access/src/membership/managed-admission.ts');
  const { decideMembership } = await import('../../access/src/membership/memberships.ts');
  const { getMembershipOutcome, latestMembershipOutcomes } = await import('../../access/src/membership/outcomes.ts');
  const scenario = await votingScenario();
  const { pool, operator, policy, propose, input, before, closing, effectiveAt, member } = scenario;
  operator.capabilities.push('authority:admin', 'membership:admin');
  try {
    const opened = await propose('Admit the regional steward');
    const ballot = await openBallot(publishing, pool, operator, opened.id, input(opened.candidateVersionId!, policy.id), randomUUID(), before);
    await pool.query("UPDATE ballots SET mode = 'binding' WHERE id = $1", [ballot.id]);
    await approveAll(scenario, ballot);
    const decision = await finalizeBallot(publishing, pool, operator, ballot.id, {
      candidateVersionId: ballot.candidateVersionId, policyVersionId: ballot.policyVersionId,
    }, randomUUID(), closing);
    assert.equal(decision.outcome, 'adopted');

    const recipient = member('regional-steward');
    const chamber = await createChamber(publishing, pool, operator, { name:'Local stewards', admissionMode:'recorded_governance_decision' }, randomUUID(), before);
    const id = 'mem_' + randomUUID();
    await pool.query(`INSERT INTO memberships (id,workspace_id,participant_id,class,state,source,admission_mode,pending_since)
      VALUES ($1,$2,$3,$4,'pending','teamseed_invitation','recorded_governance_decision',$5)`, [id, operator.workspaceId, recipient.id, chamber.class, before]);
    const reason = 'Verified the rule and exact holder.';
    const record = { decisionId: decision.id, authorizedOutcome:'admit' as const, verificationStatement:reason, expectedRevision:1 };
    await assert.rejects(recordMembershipAdmissionEvidence(publishing, pool, operator, id, record, randomUUID(), closing), {status:409});
    await assert.rejects(decideMembership(publishing, pool, operator, id, {decision:'admit',reason,expectedRevision:1}, randomUUID(), effectiveAt), {status:409});
    const request = randomUUID();
    const verified = await recordMembershipAdmissionEvidence(publishing, pool, operator, id, record, request, effectiveAt);
    assert.equal(verified.state, 'pending');
    assert.equal(verified.revision, 2);
    assert.deepEqual(await recordMembershipAdmissionEvidence(publishing, pool, operator, id, record, request, effectiveAt), verified);
    await assert.rejects(decideMembership(publishing, pool, operator, id, {decision:'decline',reason,expectedRevision:2}, randomUUID(), effectiveAt), {status:409});
    const admitted = await decideMembership(publishing, pool, operator, id, {decision:'admit',reason,expectedRevision:2,memberSummary:'Welcome.'}, randomUUID(), effectiveAt);
    assert.equal(admitted.state, 'active');
    const [reference] = await latestMembershipOutcomes(pool, recipient);
    const outcome = await getMembershipOutcome(publishing, pool, recipient, id, reference.outcomeId);
    assert.equal(outcome.memberSummary, 'Welcome.');
    assert.equal(outcome.chamberName, 'Local stewards');
    assert.ok(!JSON.stringify(outcome).includes(reason));
  } finally { await pool.end(); }
});
