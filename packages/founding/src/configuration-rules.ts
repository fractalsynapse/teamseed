import type { VotingRules } from '../../governance/src/voting-rules.ts';
import type { Configuration, ConfigurationChamber } from './redesign-model.ts';

type Rule = VotingRules['chambers'][number];
const perChamber = ['weightBy', 'approval', 'quorum', 'quorumBy', 'approvalDenominator'] as const;
const shared = ['multiClass', 'allowAbstention', 'tallyVisibility', 'effectiveTiming'] as const;

export function configurationFromRules(rules: VotingRules, registry: { class: string }[]): Configuration {
  const { chambers, aggregation, ...common } = rules;
  const weighted = aggregation.method === 'weighted_class_share';
  return { ...common, method: aggregation.method, chambers: registry.map(({ class: key }) => {
    const rule = chambers.find(item => item.class === key);
    return rule ? { ...rule, participation: 'included', ...(weighted
      ? { relativeWeight: aggregation.classWeights.find(item => item.class === key)?.weight }
      : { consentRequired: aggregation.requiredClasses.includes(key) }) } : { class: key, participation: 'excluded' };
  }), ...(weighted ? { approval: aggregation.approval, requireAllClassQuorums: aggregation.requireAllClassQuorums } : {}) };
}

export function projectConfiguration(configuration: Configuration, registry: { class: string }[]) {
  const missingFields: string[] = [];
  const method = configuration.method;
  const included: ConfigurationChamber[] = [];
  if (!method) missingFields.push('/method');
  for (const key of shared) if (configuration[key] === undefined) missingFields.push('/' + key);
  for (const chamber of registry) {
    const index = configuration.chambers.findIndex(item => item.class === chamber.class);
    if (index < 0) { missingFields.push('/chambers'); continue; }
    const item = configuration.chambers[index];
    if (!item.participation) missingFields.push('/chambers/' + index + '/participation');
    if (item.participation !== 'included') continue;
    included.push(item);
    for (const key of perChamber) if (item[key] === undefined) missingFields.push('/chambers/' + index + '/' + key);
    if (method === 'weighted_class_share' && item.relativeWeight === undefined) missingFields.push('/chambers/' + index + '/relativeWeight');
    if (method === 'chamber_consent' && item.consentRequired === undefined) missingFields.push('/chambers/' + index + '/consentRequired');
  }
  if (!included.length) missingFields.push('/chambers');
  if (method === 'weighted_class_share') {
    if (!configuration.approval) missingFields.push('/approval');
    if (configuration.requireAllClassQuorums === undefined) missingFields.push('/requireAllClassQuorums');
  }
  if (method === 'chamber_consent' && !included.some(item => item.consentRequired)) missingFields.push('/chambers');
  if (missingFields.length || !method) return { rules: null, missingFields: [...new Set(missingFields)] };
  const { multiClass, allowAbstention, tallyVisibility, effectiveTiming } = configuration as Required<Configuration>;
  const rules: VotingRules = { multiClass, allowAbstention, tallyVisibility, effectiveTiming,
    ...(configuration.bylawAmendment && { bylawAmendment: configuration.bylawAmendment }),
    chambers: included.map(({ class: key, weightBy, approval, quorum, quorumBy, approvalDenominator }) =>
      ({ class: key, weightBy, approval, quorum, quorumBy, approvalDenominator }) as Rule),
    aggregation: method === 'weighted_class_share'
      ? { method, classWeights: included.map(item => ({ class: item.class, weight: item.relativeWeight! })),
        approval: configuration.approval!, requireAllClassQuorums: configuration.requireAllClassQuorums! }
      : { method, requiredClasses: included.filter(item => item.consentRequired).map(item => item.class) } };
  return { rules, missingFields };
}
