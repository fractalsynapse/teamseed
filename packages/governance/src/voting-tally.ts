import { invalid, type ChamberClass } from '../../access/src/membership/records.ts';

type Threshold = { basisPoints: number; comparison: 'at_least' | 'more_than' };
type ChamberRule = { class: ChamberClass; weightBy: 'eligible_member' | 'eligible_capital_interest'; approval: Threshold; quorum: Threshold;
  quorumBy: 'eligible_slots' | 'eligible_weight'; approvalDenominator: 'all_cast_weight' | 'decisive_cast_weight' | 'eligible_weight' };
type ChamberConsent = { method: 'chamber_consent'; requiredClasses: ChamberClass[] };
type WeightedChambers = { method: 'weighted_class_share'; classWeights: { class: ChamberClass; weight: string }[];
  approval: Threshold; requireAllClassQuorums: boolean };
export type VotingRules = { chambers: ChamberRule[]; aggregation: ChamberConsent | WeightedChambers;
  multiClass: 'one_slot_total' | 'one_slot_per_eligible_class'; allowAbstention: boolean;
  tallyVisibility: 'operator_only' | 'members_after_finalization' | 'publishable_after_review';
  effectiveTiming: 'on_finalization' | 'scheduled_in_ballot' };

export type ChamberTallyInput = { class: ChamberClass; eligibleSlots: number; eligibleWeight: string; castSlots: number;
  approve: string; reject: string; abstain: string };

const scale = 1_000_000_000n;

function weightUnits(weight: string) {
  if (!/^(0|[1-9][0-9]{0,17})(\.[0-9]{1,9})?$/.test(weight)) throw invalid('A vote weight must be a nonnegative decimal.');
  const [integer, fraction = ''] = weight.split('.');
  return BigInt(integer) * scale + BigInt(fraction.padEnd(9, '0'));
}

function weightText(units: bigint) {
  const remainder = String(units % scale).padStart(9, '0').replace(/0+$/, '');
  return `${units / scale}${remainder ? `.${remainder}` : ''}`;
}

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
  if (rule.weightBy === 'eligible_member' && (eligibleWeight !== BigInt(eligibleSlots) * scale || countedWeight !== BigInt(castSlots) * scale)) {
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

function aggregate(rule: VotingRules['aggregation'], classes: Map<ChamberClass, EvaluatedClass>): Outcome {
  const referenced = rule.method === 'chamber_consent' ? rule.requiredClasses : rule.classWeights.map((entry) => entry.class);
  if (!referenced.length || new Set(referenced).size !== referenced.length || referenced.some((chamber) => !classes.has(chamber))) {
    throw invalid('Every class in the combined rule must appear once in the chamber rules.');
  }
  if (rule.method === 'chamber_consent') {
    const results = referenced.map((chamber) => classes.get(chamber)!.tally);
    if (!results.every(({ quorumMet }) => quorumMet)) return 'no_quorum';
    return results.every(({ approvalMet }) => approvalMet) ? 'adopted' : 'rejected';
  }
  const weighted = rule.classWeights.map((entry) => ({ ...classes.get(entry.class)!, weight: weightUnits(entry.weight) }));
  const totalWeight = weighted.reduce((sum, item) => sum + item.weight, 0n);
  if (totalWeight === 0n) throw invalid('The combined rule requires a positive total chamber weight.');
  const quorumMet = rule.requireAllClassQuorums ? [...classes.values()].every(({ tally }) => tally.quorumMet)
    : weighted.some(({ tally, weight }) => weight > 0n && tally.quorumMet);
  if (!quorumMet) return 'no_quorum';
  // Add each weighted approval ratio as a fraction and compare before any division.
  let numerator = 0n;
  let denominator = 1n;
  for (const result of weighted) {
    if (!result.tally.quorumMet || result.denominator === 0n || result.weight === 0n) continue;
    numerator = numerator * result.denominator + result.weight * result.approve * denominator;
    denominator *= result.denominator;
  }
  return passes(numerator, denominator * totalWeight, rule.approval) ? 'adopted' : 'rejected';
}

export function tallyElectorate(rules: VotingRules, samples: ChamberTallyInput[]) {
  const inputs = new Map(samples.map((sample) => [sample.class, sample]));
  const configured = new Set(rules.chambers.map(({ class: chamber }) => chamber));
  if (!configured.size || configured.size !== rules.chambers.length || inputs.size !== samples.length
    || configured.size !== inputs.size || [...configured].some((chamber) => !inputs.has(chamber))) {
    throw invalid('Enter exactly one tally for each class in the policy.');
  }
  const classes = new Map(rules.chambers.map((rule) => [rule.class, evaluateClass(rule, inputs.get(rule.class)!, rules.allowAbstention)]));
  return { outcome: aggregate(rules.aggregation, classes), classTallies: [...classes.values()].map(({ tally }) => tally) };
}
