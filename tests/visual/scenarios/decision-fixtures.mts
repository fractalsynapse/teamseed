import { expect } from '@playwright/test';
import { ballotFixture, proposalFixture } from './governance-fixture.mts';
import { sql } from './invitation-fixture.mts';
import { withReferenceTime } from '../reference-time.mts';
import { stageFinalizationVotes } from './finalization-votes.mts';

export async function recordBindingDecision({ operator, members, outcome, documentId, timeline, votesByChamber }) {
  const at = (instant, work) => instant ? withReferenceTime(instant, work) : work();
  const draft = await at(timeline?.opensAt, () => proposalFixture(members[0], operator, { documentId, title: 'Supplier onboarding decision' }));
  const { proposal, version } = draft;
  const now = Date.now();
  const opensAt = timeline?.opensAt ?? new Date(now).toISOString();
  const closesAt = timeline?.closesAt ?? new Date(now + 9000).toISOString();
  const effectiveAt = timeline?.effectiveAt ?? new Date(now + 86_400_000).toISOString();
  const ballot = await at(timeline?.opensAt, () => ballotFixture(operator, draft, closesAt, opensAt, effectiveAt));
  // Production creation selects sandbox. These acceptance cases exercise the disposable binding fixture.
  sql(`UPDATE ballots SET mode='binding' WHERE id='${ballot.id}' AND terminal_state IS NULL`);
  if (votesByChamber) stageFinalizationVotes(ballot.id, timeline?.votesAt ?? opensAt, votesByChamber);
  else if (outcome !== 'no_quorum') await at(timeline?.votesAt, async () => {
    for (const [index, member] of members.entries()) {
      const detail = await member.read('getBallot', {ballotId: ballot.id});
      const chamber = ['employee', 'supplier', 'customer', 'investor'][index];
      const slot = detail.slots.find(({state, class: capacity}) => state === 'eligible' && capacity === chamber);
      expect(slot).toBeTruthy();
      await member.write('castVote', {candidateVersionId: version.id, participationId: slot.id,
        choice: outcome === 'adopted' ? 'approve' : 'reject'}, {ballotId: ballot.id});
    }
  });
  if (!timeline) await expect.poll(async () => (await operator.read('getBallot', {ballotId: ballot.id})).ballot.state,
    {timeout: 14000}).toBe('closed');
  const decision = await at(timeline?.decidedAt, () => operator.write('finalizeBallot',
    {candidateVersionId: version.id, policyVersionId: ballot.policyVersionId}, {ballotId: ballot.id}));
  expect(decision.outcome).toBe(outcome);
  return {ballot, decision, proposal, version};
}
