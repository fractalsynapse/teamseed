import type { ComparisonStatus } from '../../../contracts/src/measure-target.ts';

export const comparisonStatusLabels: Record<ComparisonStatus, string> = {
  within_target: 'Within target',
  above_target: 'Above target',
  below_target: 'Below target',
  outside_target: 'Outside target',
  awaiting_target: 'Awaiting target',
  awaiting_observation: 'Awaiting observation',
  comparison_unavailable: 'Comparison unavailable',
};
