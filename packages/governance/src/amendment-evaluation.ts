import { invalid } from '../../access/src/membership/records.ts';
import { amendmentConsent, amendmentVotingRules, weightUnits, type AmendmentConsent, type AmendmentScenario, type VotingRules } from '../../contracts/src/voting-rules.ts';
import { tallyElectorate, type ChamberTallyInput } from './voting-tally.ts';

export function tallySelectedRules(rules: VotingRules, samples: ChamberTallyInput[]) {
  if (rules.chambers.length === 0 && samples.length === 0) return { outcome: 'no_quorum' as const, classTallies: [] };
  return tallyElectorate(rules, samples);
}

export function evaluateSamples(rules: VotingRules, samples: ChamberTallyInput[], scenario?: AmendmentScenario): ReturnType<typeof tallyElectorate> & { amendmentConsent?: AmendmentConsent } {
  if (!scenario) return tallyElectorate(rules, samples);
  const branch = rules.bylawAmendment;
  if (!branch) throw invalid('Configure the bylaw amendment rule before testing it.');
  if (scenario.phase === 'caretaker' && !branch.caretaker) throw invalid('The amendment rule does not include caretaker activation.');
  const known = new Set(branch.chambers.map(rule => rule.class));
  const activated = scenario.previouslyActivatedClasses ?? [];
  if (new Set(activated).size !== activated.length || activated.some(key => !known.has(key))
    || new Set(samples.map(sample => sample.class)).size !== known.size
    || samples.length !== known.size || samples.some(sample => !known.has(sample.class))) {
    throw invalid('Enter exactly one sample for each configured amendment chamber and use only configured activation keys.');
  }
  // An eligible opening electorate cannot make a previously activated chamber inactive.
  const active = [...activated, ...samples.filter(sample => sample.eligibleSlots >= (branch.caretaker?.minimumEligibleMembers ?? Infinity)
    && weightUnits(sample.eligibleWeight) > 0n).map(sample => sample.class)];
  const phase = known.size === new Set(active).size ? 'standard' : scenario.phase;
  const consent = amendmentConsent(branch, 'simulated', phase, new Date(scenario.asOf).toISOString(), active);
  const selected = samples.filter(sample => consent.requiredClasses.includes(sample.class));
  if (samples.some(sample => consent.exemptClasses.includes(sample.class) &&
    (sample.castSlots !== 0 || [sample.approve, sample.reject, sample.abstain].some(weight => weightUnits(weight) !== 0n)))) {
    throw invalid('Caretaker-exempt chambers cannot have sample votes.');
  }
  // Validate every sample, including the eligibility reported for exempt chambers.
  tallyElectorate(amendmentVotingRules(rules, { ...consent, requiredClasses: [...known] }), samples);
  return { ...tallySelectedRules(amendmentVotingRules(rules, consent), selected), amendmentConsent: consent };
}
