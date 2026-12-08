import { comparisonLabels, measureValue, targetText, type MeasureTarget } from '../../../contracts/src/measure-target.ts';
import { compareMeasureTargets } from '../../../knowledge/src/targets.ts';

type Measure = { id: string; title: string; unit: string; path: string };
export type TargetChange = ReturnType<typeof compareMeasureTargets>[number] & { measure?: Measure };

export function groupTargetChanges(base: readonly MeasureTarget[], candidate: readonly MeasureTarget[], measures: readonly Measure[],
  sectionFor: (change: TargetChange, measure: Measure) => number | undefined) {
  const definitions = new Map(measures.map((measure) => [measure.id, measure]));
  const standalone: TargetChange[] = [];
  const sectionTargets = new Map<number, TargetChange[]>();
  for (const change of compareMeasureTargets(base, candidate)) {
    const measure = definitions.get(change.measureId);
    const row = { ...change, measure };
    const position = measure ? sectionFor(row, measure) : undefined;
    if (position === undefined) standalone.push(row);
    else {
      const group = sectionTargets.get(position) ?? [];
      group.push(row);
      sectionTargets.set(position, group);
    }
  }
  return { standalone, sectionTargets };
}

function describeTarget(target: MeasureTarget | undefined, unit?: string, textRules?: boolean) {
  if (!target) return 'None';
  if (!textRules) return targetText(target.target, target.comparison, unit);
  const value = measureValue(target.target, unit);
  return target.comparison ? `${comparisonLabels[target.comparison]} ${value}` : value;
}

export function MeasureChangeRows({ changes, textRules }: { changes: readonly TargetChange[]; textRules?: boolean }) {
  return <>{changes.map(({ measureId, measure, before, after }) => <div key={measureId}>
    <dt>{measure ? <a href={measure.path}>{measure.title}</a> : `Measure target · ${measureId}`}</dt>
    <dd>{`${describeTarget(before, measure?.unit, textRules)} → ${describeTarget(after, measure?.unit, textRules)}`}</dd>
  </div>)}</>;
}
