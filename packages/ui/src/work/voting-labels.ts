import type { VotingRules } from '../../../governance/src/voting-tally.ts';
import { labelByClass, type ChamberLabel } from '../../../access/src/membership/chamber-labels.ts';
import { chamberLabel } from './membership-labels.ts';

export const ballotLabels = { open: 'Open', scheduled: 'Scheduled', closed: 'Closed', finalized: 'Finalized', cancelled: 'Cancelled' };
export const outcomeLabels = { adopted: 'Adopted', rejected: 'Rejected', no_quorum: 'No quorum' };
const percentage = new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 2 });

export function thresholdLabel(rule: { basisPoints: number; comparison: string }) {
  return `${rule.comparison === 'at_least' ? 'At least' : 'More than'} ${percentage.format(rule.basisPoints / 10000)}`;
}

export function approvalLabel(aggregation: VotingRules['aggregation'], chamberLabels?: readonly ChamberLabel[]) {
  return aggregation.method === 'weighted_class_share'
    ? `${thresholdLabel(aggregation.approval)} combined approval`
    : `Consent from ${aggregation.requiredClasses.map(key => chamberLabel(key, labelByClass(chamberLabels, key))).join(', ')}`;
}
