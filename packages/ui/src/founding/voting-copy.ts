import type { Configuration } from '../../../founding/src/redesign-model.ts';

export const approvalCountOptions = [
  ['decisive_cast_weight', 'Approve and reject votes'],
  ['all_cast_weight', 'All votes cast'],
  ['eligible_weight', 'All eligible weight'],
] as const;

export const multipleChamberOptions = [
  ['one_slot_total', 'One slot per ballot'],
  ['one_slot_per_eligible_class', 'One slot per eligible chamber'],
] as const;

export const tallyVisibilityOptions = [
  ['operator_only', 'Operators only'],
  ['members_after_finalization', 'Members after finalization'],
  ['publishable_after_review', 'Publishable after review'],
] as const;

export const effectiveTimingOptions = [
  ['on_finalization', 'On finalization'],
  ['scheduled_in_ballot', 'Scheduled in ballot'],
] as const;

const votingFieldNames: Record<string, string> = {
  method: 'Decision rule', multiClass: 'Eligible in multiple chambers', allowAbstention: 'Offer abstention',
  tallyVisibility: 'Tally visibility', effectiveTiming: 'Effective timing', participation: 'Participation',
  weightBy: 'Vote weights', quorum: 'Required quorum', quorumBy: 'Quorum counts',
  approvalDenominator: 'Approval counts', relativeWeight: 'Relative weight', consentRequired: 'Consent',
  requireAllClassQuorums: 'Quorum requirement',
};

export function missingVotingRuleGuidance(
  configuration: Configuration, registry: { class: string; name: string }[], missingFields: string[],
) {
  const included = configuration.chambers.filter(chamber => chamber.participation === 'included');
  const global: string[] = [];
  const byChamber = new Map<string, string[]>();
  const guidance: string[] = [];
  for (const path of missingFields) {
    const [, field, index, key] = path.split('/');
    if (field !== 'chambers') {
      global.push(field === 'approval' ? 'Overall approval' : votingFieldNames[field] ?? 'Voting policy');
    } else if (index !== undefined && key) {
      const chamber = configuration.chambers[Number(index)]?.class;
      const name = registry.find(item => item.class === chamber)?.name;
      if (name) {
        const fields = byChamber.get(name) ?? [];
        fields.push(key === 'approval' ? 'Chamber approval' : votingFieldNames[key] ?? 'Voting rules');
        byChamber.set(name, fields);
      }
    } else if (!included.length) {
      guidance.push('Set at least one chamber to Participates.');
    } else if (configuration.method === 'chamber_consent' && included.every(chamber => !chamber.consentRequired)) {
      guidance.push('Check Require consent for at least one participating chamber.');
    }
  }
  return [...guidance, ...(global.length ? ['Set ' + global.join(', ') + '.'] : []),
    ...Array.from(byChamber, ([name, fields]) => name + ' needs ' + fields.join(', ') + '.')];
}
