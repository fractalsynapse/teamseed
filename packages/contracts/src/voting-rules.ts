import type { ChamberClass } from '../../access/src/membership/records.ts';
import { OperationProblem } from '../../runtime/src/problem.ts';

const invalidRule = (message: string) => new OperationProblem(422, 'invalid_input', message);

export type Threshold = { basisPoints: number; comparison: 'at_least' | 'more_than' };
export type ChamberRule = { class: ChamberClass; weightBy: 'eligible_member' | 'eligible_capital_interest'; approval: Threshold; quorum: Threshold;
  quorumBy: 'eligible_slots' | 'eligible_weight'; approvalDenominator: 'all_cast_weight' | 'decisive_cast_weight' | 'eligible_weight' };
type ChamberConsent = { method: 'chamber_consent'; requiredClasses: ChamberClass[] };
type WeightedChambers = { method: 'weighted_class_share'; classWeights: { class: ChamberClass; weight: string }[];
  approval: Threshold; requireAllClassQuorums: boolean };
export type VotingRules = { chambers: ChamberRule[]; aggregation: ChamberConsent | WeightedChambers;
  multiClass: 'one_slot_total' | 'one_slot_per_eligible_class'; allowAbstention: boolean;
  tallyVisibility: 'operator_only' | 'members_after_finalization' | 'publishable_after_review';
  effectiveTiming: 'on_finalization' | 'scheduled_in_ballot' };

export const voteWeightScale = 1_000_000_000n;

export function weightUnits(weight: string) {
  if (!/^(0|[1-9][0-9]{0,17})(\.[0-9]{1,9})?$/.test(weight)) throw invalidRule('A vote weight must be a nonnegative decimal.');
  const [integer, fraction = ''] = weight.split('.');
  return BigInt(integer) * voteWeightScale + BigInt(fraction.padEnd(9, '0'));
}

export function weightText(units: bigint) {
  const remainder = String(units % voteWeightScale).padStart(9, '0').replace(/0+$/, '');
  return `${units / voteWeightScale}${remainder ? `.${remainder}` : ''}`;
}

export function validateVotingRules(rules: VotingRules) {
  const chambers = new Set(rules.chambers.map((rule) => rule.class));
  if (!chambers.size || chambers.size !== rules.chambers.length) {
    throw invalidRule('Configure each voting chamber once.');
  }
  const { aggregation } = rules;
  const referenced = aggregation.method === 'chamber_consent' ? aggregation.requiredClasses : aggregation.classWeights.map((entry) => entry.class);
  if (!referenced.length || new Set(referenced).size !== referenced.length || referenced.some((chamber) => !chambers.has(chamber))) {
    throw invalidRule('Every class in the combined rule must appear once in the chamber rules.');
  }
  if (aggregation.method === 'weighted_class_share' && !aggregation.classWeights.some(({ weight }) => weightUnits(weight) > 0n)) {
    throw invalidRule('The combined rule requires a positive total chamber weight.');
  }
}
