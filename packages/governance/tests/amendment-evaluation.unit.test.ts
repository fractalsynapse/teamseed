import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateVotingRules, type ChamberRule, type VotingRules } from '../../contracts/src/voting-rules.ts';
import { evaluateSamples } from '../src/amendment-evaluation.ts';
import { commencementAnniversary } from '../src/bylaw-caretaker.ts';

const employee: ChamberRule = { class: 'employee', weightBy: 'eligible_member', approval: { comparison: 'more_than', basisPoints: 5000 },
  quorum: { comparison: 'at_least', basisPoints: 5000 }, quorumBy: 'eligible_slots', approvalDenominator: 'decisive_cast_weight' };
const supplier: ChamberRule = { ...employee, class: 'supplier', weightBy: 'eligible_capital_interest' };
const rules: VotingRules = {
  chambers: [employee], aggregation: { method: 'chamber_consent', requiredClasses: ['employee'] },
  multiClass: 'one_slot_total', allowAbstention: true, tallyVisibility: 'members_after_finalization', effectiveTiming: 'on_finalization',
  bylawAmendment: { chambers: [employee, supplier], multiClass: 'one_slot_per_eligible_class', caretaker: { minimumEligibleMembers: 1 } },
};
const asOf = '2026-12-12T00:00:00.000Z';
const empty = { class: 'supplier', eligibleSlots: 0, eligibleWeight: '0', castSlots: 0, approve: '0', reject: '0', abstain: '0' };
const passes = { ...empty, class: 'employee', eligibleSlots: 1, eligibleWeight: '1', castSlots: 1, approve: '1' };

test('amendment thresholds reject exact ties without rounding and accept the next decimal unit', () => {
  const weight = { ...empty, eligibleSlots: 2, castSlots: 2, eligibleWeight: '200000000000000000.000000001',
    approve: '100000000000000000', reject: '100000000000000000' };
  assert.equal(evaluateSamples(rules, [passes, weight], { phase: 'standard', asOf }).outcome, 'rejected');
  assert.equal(evaluateSamples(rules, [passes, { ...weight, approve: '100000000000000000.000000001' }],
    { phase: 'standard', asOf }).outcome, 'adopted');
  const weaker = { ...supplier, approval: { comparison: 'at_least' as const, basisPoints: 5000 } };
  assert.throws(() => validateVotingRules({ ...rules, bylawAmendment: { ...rules.bylawAmendment!, chambers: [employee, weaker] } }), { status: 422 });
});

test('sample caretaker requires activated chambers even if their voters depart and rejects votes from exemptions', () => {
  const partial = evaluateSamples(rules, [passes, empty], { phase: 'caretaker', asOf });
  assert.equal(partial.outcome, 'adopted');
  assert.deepEqual(partial.amendmentConsent?.exemptClasses, ['supplier']);
  const noVoters = evaluateSamples(rules, [{ ...empty, class: 'employee' }, empty], { phase: 'caretaker', asOf });
  assert.equal(noVoters.outcome, 'no_quorum');
  assert.deepEqual(noVoters.amendmentConsent?.requiredClasses, []);
  assert.equal(evaluateSamples(rules, [passes, empty], { phase: 'caretaker', asOf, previouslyActivatedClasses: ['supplier'] }).outcome, 'no_quorum');
  assert.throws(() => evaluateSamples({ ...rules, bylawAmendment: { ...rules.bylawAmendment!, caretaker: { minimumEligibleMembers: 2 } } },
    [passes, empty], { phase: 'caretaker', asOf }), { status: 422 });
  assert.throws(() => evaluateSamples(rules, [passes], { phase: 'standard', asOf }), { status: 422 });
  assert.equal(evaluateSamples(rules, [passes]).outcome, 'adopted');
});

test('commencement anniversary uses the original UTC time and clamps February 29', () => {
  assert.equal(commencementAnniversary('2024-02-29T23:42:17.120Z'), '2025-02-28T23:42:17.120Z');
  assert.equal(commencementAnniversary('2025-03-09T06:00:00.000Z'), '2026-03-09T06:00:00.000Z');
});
