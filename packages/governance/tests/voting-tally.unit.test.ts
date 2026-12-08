import assert from 'node:assert/strict';
import { test } from 'node:test';
import { displayApproval, tallyElectorate, type ChamberTallyInput, type VotingRules } from '../src/voting-tally.ts';

const quorum = { basisPoints: 5000, comparison: 'at_least' } as const;
const approval = { basisPoints: 7250, comparison: 'at_least' } as const;
const classRule = { weightBy: 'eligible_member', approval, quorum, quorumBy: 'eligible_slots', approvalDenominator: 'decisive_cast_weight' } as const;
const sample: ChamberTallyInput[] = [
  { class: 'supplier', eligibleSlots: 25, eligibleWeight: '25', castSlots: 18, approve: '12', reject: '4', abstain: '2' },
  { class: 'customer', eligibleSlots: 16, eligibleWeight: '16', castSlots: 11, approve: '8', reject: '2', abstain: '1' },
  { class: 'employee', eligibleSlots: 15, eligibleWeight: '15', castSlots: 10, approve: '6', reject: '4', abstain: '0' },
  { class: 'investor', eligibleSlots: 6, eligibleWeight: '6', castSlots: 5, approve: '3', reject: '1', abstain: '1' },
];
const rules: VotingRules = { chambers: sample.map(({ class: chamber }) => ({ ...classRule, class: chamber })), aggregation: {
  method: 'weighted_class_share', classWeights: sample.map(({ class: chamber }, index) => ({ class: chamber, weight: ['0.4', '0.25', '0.25', '0.10'][index] })),
  approval, requireAllClassQuorums: true,
}, multiClass: 'one_slot_total', allowAbstention: true, tallyVisibility: 'members_after_finalization', effectiveTiming: 'scheduled_in_ballot' };

test('the supplier onboarding weighted share meets exactly 72.5 percent and fails a strict threshold at the same value', () => {
  const tally = tallyElectorate(rules, sample);
  assert.equal(tally.outcome, 'adopted');
  assert.equal(tally.classTallies[0].countedWeight, '18');
  assert.equal(displayApproval(rules, tally.classTallies).combined, 0.725);
  assert.equal(displayApproval(rules, tally.classTallies).individual.get('supplier'), 0.75);
  assert.ok(tally.classTallies.every(({ quorumMet }) => quorumMet));
  assert.equal(rules.aggregation.method, 'weighted_class_share');
  assert.equal(tallyElectorate({ ...rules, aggregation: { ...rules.aggregation, approval: { ...approval, comparison: 'more_than' } } }, sample).outcome, 'rejected');
});

test('a failed class retains its share of the denominator, while a zero denominator cannot approve', () => {
  assert.equal(rules.aggregation.method, 'weighted_class_share');
  const mustMeetAll = { ...rules, aggregation: { ...rules.aggregation, approval: { ...approval, basisPoints: 6000 } } };
  const noSupplier = sample.map((entry) => entry.class === 'supplier' ? { ...entry, castSlots: 0, approve: '0', reject: '0', abstain: '0' } : entry);
  assert.equal(tallyElectorate(mustMeetAll, noSupplier).outcome, 'no_quorum');
  assert.equal(displayApproval(mustMeetAll, noSupplier).combined, null);
  assert.equal(tallyElectorate({ ...mustMeetAll, aggregation: { ...mustMeetAll.aggregation, requireAllClassQuorums: false } }, noSupplier).outcome, 'rejected');
  const abstained = sample.map((entry) => entry.class === 'supplier' ? { ...entry, approve: '0', reject: '0', abstain: '18' } : entry);
  const consent: VotingRules = { ...rules, aggregation: { method: 'chamber_consent', requiredClasses: ['supplier'] } };
  const tally = tallyElectorate(consent, abstained);
  assert.equal(tally.outcome, 'rejected');
  assert.ok(tally.classTallies[0].quorumMet);
  assert.equal(tally.classTallies[0].approvalMet, false);
});

test('fractional capital weights compare without rounding and incoherent samples fail validation', () => {
  const capital = { ...sample[3], eligibleSlots: 3, castSlots: 2, eligibleWeight: '0.300000003',
    approve: '0.100000001', reject: '0.100000001', abstain: '0' };
  const configuration: VotingRules = { ...rules, chambers: [{ ...classRule, class: 'investor', weightBy: 'eligible_capital_interest',
    quorumBy: 'eligible_weight', approval: quorum }], aggregation: { method: 'chamber_consent', requiredClasses: ['investor'] } };
  assert.equal(tallyElectorate(configuration, [capital]).outcome, 'adopted');
  assert.equal(tallyElectorate(configuration, [{ ...capital, approve: '0.100000000' }]).outcome, 'rejected');
  assert.throws(() => tallyElectorate(configuration, [{ ...capital, reject: '1' }]), { status: 422 });
  assert.throws(() => tallyElectorate(configuration, [capital, capital]), { status: 422 });
  assert.throws(() => tallyElectorate(configuration, []), { status: 422 });
});
