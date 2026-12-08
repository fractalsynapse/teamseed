import { OperationProblem } from '../../runtime/src/problem.ts';
import type { MeasureTarget } from './books.ts';

export const invalidDraft = (message: string) => new OperationProblem(422, 'invalid_input', message);
type Definition = { id: string; unit: string };

function valuePattern(value: string, unit: string) {
  const literal = `${value} ${unit}`.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<![\\p{Letter}\\p{Number}.-])${literal}(?![\\p{Letter}\\p{Number}])`, 'gu');
}

export function linkedTargetWordingStart(wording: string, value: string, unit: string) {
  const matches = [...wording.matchAll(valuePattern(value, unit))];
  return matches.length === 1 ? matches[0].index : undefined;
}

export function inheritComparison(entry: MeasureTarget, base?: MeasureTarget): MeasureTarget {
  return !entry.comparison && base?.comparison ? { ...entry, comparison: base.comparison } : entry;
}

export function compareMeasureTargets(base: readonly MeasureTarget[], candidate: readonly MeasureTarget[]) {
  const original = new Map(base.map((target) => [target.measureId, target]));
  const proposed = new Map(candidate.map((target) => [target.measureId, target]));
  return [...new Set([...original.keys(), ...proposed.keys()])].flatMap((measureId) => {
    const before = original.get(measureId);
    const after = proposed.get(measureId);
    if (before?.target === after?.target && before?.comparison === after?.comparison) return [];
    return [{ measureId, before, after }];
  });
}

export function findTargetChangeSection(sections: readonly { before: string; after: string }[],
  target: ReturnType<typeof compareMeasureTargets>[number], unit: string) {
  const matching = sections.flatMap((section, index) => {
    const matchesBefore = !target.before || linkedTargetWordingStart(section.before, target.before.target, unit) !== undefined;
    const matchesAfter = !target.after || linkedTargetWordingStart(section.after, target.after.target, unit) !== undefined;
    return matchesBefore && matchesAfter ? [index] : [];
  });
  return matching.length === 1 ? matching[0] : undefined;
}

export function rebaseDraftTargets(original: readonly MeasureTarget[], governing: readonly MeasureTarget[],
  draft: { measureTargets: MeasureTarget[]; bodyMarkdown: string }, definitions: Definition[]) {
  const merged = new Map(governing.map((target) => [target.measureId, target]));
  for (const { measureId, before, after } of compareMeasureTargets(original, draft.measureTargets)) {
    if (!after) continue;
    const current = merged.get(measureId);
    merged.set(measureId, before && current ? {
      measureId,
      target: after.target !== before.target ? after.target : current.target,
      comparison: after.comparison !== before.comparison ? after.comparison : current.comparison,
    } : after);
  }
  const measureTargets = [...merged.values()];
  const changes = compareMeasureTargets(draft.measureTargets, measureTargets).flatMap(({ after }) => after ? [after] : []);
  try {
    const { bodyMarkdown } = changes.length
      ? applyEditionTargets(draft, draft.bodyMarkdown, changes, definitions)
      : draft;
    return { measureTargets, bodyMarkdown };
  } catch (error) {
    if (!(error instanceof OperationProblem)) throw error;
    return { measureTargets, bodyMarkdown: draft.bodyMarkdown, issue: error.message };
  }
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
