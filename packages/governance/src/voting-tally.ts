import { invalid, type ChamberClass } from '../../access/src/membership/records.ts';

import { validateVotingRules, voteWeightScale, weightText, weightUnits, type ChamberRule, type Threshold, type VotingRules } from '../../contracts/src/voting-rules.ts';

export type { VotingRules } from '../../contracts/src/voting-rules.ts';
export { weightText, weightUnits } from '../../contracts/src/voting-rules.ts';

export type ChamberTallyInput = { class: ChamberClass; eligibleSlots: number; eligibleWeight: string; castSlots: number;
  approve: string; reject: string; abstain: string };

function passes(numerator: bigint, denominator: bigint, threshold: Threshold) {
  if (denominator === 0n) return false;
  const difference = numerator * 10_000n - denominator * BigInt(threshold.basisPoints);
  return threshold.comparison === 'at_least' ? difference >= 0n : difference > 0n;
}

function evaluateClass(rule: ChamberRule, sample: ChamberTallyInput, allowAbstention: boolean) {
  const [approve, reject, abstain, eligibleWeight] = [sample.approve, sample.reject, sample.abstain, sample.eligibleWeight].map(weightUnits);
  const countedWeight = approve + reject + abstain;
  const { eligibleSlots, castSlots } = sample;
  if (![eligibleSlots, castSlots].every(Number.isSafeInteger) || castSlots < 0 || castSlots > eligibleSlots || countedWeight > eligibleWeight
    || (castSlots === 0 && countedWeight > 0n) || (!allowAbstention && abstain > 0n)) {
    throw invalid('Eligible slots and weights must cover the recorded votes.');
  }
  if (rule.weightBy === 'eligible_member' && (eligibleWeight !== BigInt(eligibleSlots) * voteWeightScale || countedWeight !== BigInt(castSlots) * voteWeightScale)) {
    throw invalid('With equal member weights, the weights must match the number of slots.');
  }
  const quorumMet = rule.quorumBy === 'eligible_slots'
    ? passes(BigInt(castSlots), BigInt(eligibleSlots), rule.quorum)
    : passes(countedWeight, eligibleWeight, rule.quorum);
  const denominator = { all_cast_weight: countedWeight, decisive_cast_weight: approve + reject, eligible_weight: eligibleWeight }[rule.approvalDenominator];
  return { approve, denominator, tally: { class: rule.class, eligibleSlots, castSlots, eligibleWeight: weightText(eligibleWeight),
    countedWeight: weightText(countedWeight), approve: weightText(approve), reject: weightText(reject), abstain: weightText(abstain),
    quorumMet, approvalMet: passes(approve, denominator, rule.approval) } };
}

type Outcome = 'adopted' | 'rejected' | 'no_quorum';
type EvaluatedClass = ReturnType<typeof evaluateClass>;

function weightedApproval(rule: Extract<VotingRules['aggregation'], { method: 'weighted_class_share' }>, classes: Map<ChamberClass, EvaluatedClass>) {
  const weighted = rule.classWeights.map((entry) => ({ ...classes.get(entry.class)!, weight: weightUnits(entry.weight) }));
  const totalWeight = weighted.reduce((sum, item) => sum + item.weight, 0n);
  const quorumMet = rule.requireAllClassQuorums ? [...classes.values()].every(({ tally }) => tally.quorumMet)
    : weighted.some(({ tally, weight }) => weight > 0n && tally.quorumMet);
  if (!quorumMet) return null;
  // Add each weighted approval ratio as a fraction and compare before any division.
  let numerator = 0n;
  let denominator = 1n;
  for (const result of weighted) {
    if (!result.tally.quorumMet || result.denominator === 0n || result.weight === 0n) continue;
    numerator = numerator * result.denominator + result.weight * result.approve * denominator;
    denominator *= result.denominator;
  }
  return { numerator, denominator: denominator * totalWeight };
}

function evaluateElectorate(rules: VotingRules, samples: ChamberTallyInput[]) {
  validateVotingRules(rules);
  const inputs = new Map(samples.map((sample) => [sample.class, sample]));
  const configured = new Set(rules.chambers.map(({ class: chamber }) => chamber));
  if (inputs.size !== samples.length
    || configured.size !== inputs.size || [...configured].some((chamber) => !inputs.has(chamber))) {
    throw invalid('Enter exactly one tally for each class in the policy.');
  }
  return new Map(rules.chambers.map((rule) => [rule.class, evaluateClass(rule, inputs.get(rule.class)!, rules.allowAbstention)]));
}

function aggregate(rule: VotingRules['aggregation'], classes: Map<ChamberClass, EvaluatedClass>): Outcome {
  if (rule.method === 'chamber_consent') {
    const results = rule.requiredClasses.map((chamber) => classes.get(chamber)!.tally);
    if (!results.every(({ quorumMet }) => quorumMet)) return 'no_quorum';
    return results.every(({ approvalMet }) => approvalMet) ? 'adopted' : 'rejected';
  }
  const approval = weightedApproval(rule, classes);
  if (!approval) return 'no_quorum';
  return passes(approval.numerator, approval.denominator, rule.approval) ? 'adopted' : 'rejected';
}

export function tallyElectorate(rules: VotingRules, samples: ChamberTallyInput[]) {
  const classes = evaluateElectorate(rules, samples);
  return { outcome: aggregate(rules.aggregation, classes), classTallies: [...classes.values()].map(({ tally }) => tally) };
}

export function displayApproval(rules: VotingRules, samples: ChamberTallyInput[]) {
  const asRatio = (numerator: bigint, denominator: bigint) => denominator > 0n
    ? Number((numerator * 10_000n + denominator / 2n) / denominator) / 10_000
    : null;
  const classes = evaluateElectorate(rules, samples);
  const individual = new Map([...classes].map(([chamber, row]) => [chamber, asRatio(row.approve, row.denominator)]));
  const combined = rules.aggregation.method === 'weighted_class_share' ? weightedApproval(rules.aggregation, classes) : null;
  return { individual, combined: combined && asRatio(combined.numerator, combined.denominator) };
}
