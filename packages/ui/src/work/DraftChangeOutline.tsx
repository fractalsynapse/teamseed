import type { MeasureTarget } from '../../../contracts/src/measure-target.ts';
import { findTargetChangeSection } from '../../../knowledge/src/targets.ts';
import type { compareSections } from './book-sections.ts';
import { groupTargetChanges, MeasureChangeRows, type TargetChange } from './MeasureChangeRows.tsx';

type Changes = ReturnType<typeof compareSections>;

type Measure = { id: string; title: string; unit: string; path: string };

export function compareDraftMeasures(changes: Changes, base: readonly MeasureTarget[], targets: readonly MeasureTarget[],
  measures: readonly Measure[]) {
  return groupTargetChanges(base, targets, measures, (change, { unit }) => {
    const { before, after } = change;
    return before && after && before.target !== after.target && before.comparison === after.comparison
      ? findTargetChangeSection(changes, change, unit) : undefined;
  });
}

export function DraftTargetChanges({ changes }: { changes: readonly TargetChange[] }) {
  if (!changes.length) return null;
  return <section className="draft-governing-changes" aria-label="Measure target changes">
    <h3>Measure target changes</h3>
    <dl><MeasureChangeRows changes={changes} textRules /></dl>
  </section>;
}

export function DraftChangeOutline({ changes, sectionTargets, openSection }: {
  changes: Changes;
  sectionTargets: ReadonlyMap<number, readonly TargetChange[]>;
  openSection: (index: number, trigger: HTMLButtonElement) => void;
}) {
  return <ul className="draft-change-outline" aria-label="Draft changes">{changes.map((change, index) => <li key={index}>
      <div>
        <button className="add-draft-section" type="button" onClick={(event) => openSection(index, event.currentTarget)}>{change.label}</button>
        {sectionTargets.has(index) && <p>Includes a linked measure target</p>}
      </div>
      <strong className={`section-kind ${change.kind.toLowerCase()}`}>{change.kind}</strong>
    </li>)}</ul>;
}
