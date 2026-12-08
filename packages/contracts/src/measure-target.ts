export type TargetComparison = 'at_most' | 'at_least' | 'equal_to';
export type TargetResult = 'within_target' | 'above_target' | 'below_target' | 'outside_target';
export type ComparisonStatus = TargetResult | 'awaiting_target' | 'awaiting_observation' | 'comparison_unavailable';
export type MeasureTarget = { measureId: string; target: string; comparison?: TargetComparison };

export const comparisonSymbols = { at_most: '≤', at_least: '≥', equal_to: '=' } as const;
export const comparisonLabels = { at_most: 'At most', at_least: 'At least', equal_to: 'Equal to' } as const;
export function measureValue(value: string, unit?: string) {
  if (!unit) return value;
  const label = unit === 'business days' && Number(value) === 1 ? 'business day' : unit;
  return `${value}${label === '%' ? '' : ' '}${label}`;
}
export function targetText(value: string, comparison?: TargetComparison | null, unit?: string) {
  return [comparison && comparisonSymbols[comparison], measureValue(value, unit)].filter(Boolean).join(' ');
}

// Both wire decimals have at most nine fractional digits. Scale them to the same exact integer.
function scaled(value: string) {
  const [integer, fraction = ''] = value.replace(/^-/, '').split('.');
  return BigInt(integer + fraction.padEnd(9, '0')) * (value.startsWith('-') ? -1n : 1n);
}

export function compareTarget(value: string, target: string, comparison: TargetComparison): TargetResult {
  const result = scaled(value) - scaled(target);
  if (comparison === 'at_most' && result > 0n) return 'above_target';
  if (comparison === 'at_least' && result < 0n) return 'below_target';
  if (comparison === 'equal_to' && result !== 0n) return 'outside_target';
  return 'within_target';
}
