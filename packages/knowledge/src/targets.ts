import { OperationProblem } from '../../runtime/src/problem.ts';
import type { MeasureTarget } from './books.ts';

export const invalidDraft = (message: string) => new OperationProblem(422, 'invalid_input', message);
type Definition = { id: string; unit: string };

function valuePattern(value: string, unit: string) {
  const literal = `${value} ${unit}`.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<![\\p{Letter}\\p{Number}.-])${literal}(?![\\p{Letter}\\p{Number}])`, 'gu');
}

export function inheritComparison(entry: MeasureTarget, base?: MeasureTarget): MeasureTarget {
  return !entry.comparison && base?.comparison ? { ...entry, comparison: base.comparison } : entry;
}

export function applyEditionTargets(base: { measureTargets: MeasureTarget[]; bodyMarkdown: string } | undefined,
  bodyMarkdown: string, changes: MeasureTarget[], definitions: Definition[]) {
  const targets = new Map(base?.measureTargets.map((entry) => [entry.measureId, entry]) ?? []);
  const known = new Map(definitions.map((item) => [item.id, item.unit]));
  const seen = new Set<string>();

  for (const change of changes) {
    const { measureId, target } = change;
    if (!known.has(measureId) || seen.has(measureId)) throw invalidDraft('Each target must identify a different measure on this strategy.');
    seen.add(measureId);
    const baseTarget = targets.get(measureId);
    const revised = inheritComparison(change, baseTarget);
    if (!revised.comparison && baseTarget?.target !== target) {
      throw invalidDraft('Choose how this result should be compared with its target.');
    }
    targets.set(measureId, revised);
  }
  for (const { measureId, target: previous } of base?.measureTargets ?? []) {
    const unit = known.get(measureId);
    if (!unit || !base?.bodyMarkdown.match(valuePattern(previous, unit))?.length) continue;
    const next = targets.get(measureId)?.target ?? previous;
    const priorReferences = bodyMarkdown.match(valuePattern(previous, unit))?.length ?? 0;
    if (next === previous && priorReferences > 0) continue;

    const nextReferences = bodyMarkdown.match(valuePattern(next, unit))?.length ?? 0;
    if (next !== previous && nextReferences === 1 && priorReferences === 0) continue;
    if (next !== previous && priorReferences === 1 && nextReferences === 0) {
      bodyMarkdown = bodyMarkdown.replace(valuePattern(previous, unit), `${next} ${unit}`);
      continue;
    }
    throw invalidDraft('Keep one clear statement of the strategy target in the wording, or change the target with the wording.');
  }

  return { bodyMarkdown, measureTargets: Array.from(targets.values()) };
}
