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

export const outsideTarget = (status: ComparisonStatus) => ['above_target', 'below_target', 'outside_target'].includes(status);

export function measureDisplayPriority(status: ComparisonStatus) {
  if (outsideTarget(status)) return 0;
  return status === 'within_target' ? 1 : 2;
}
