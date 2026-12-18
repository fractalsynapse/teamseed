import type { ComponentProps } from 'react';
import { SectionDiff as Comparison } from '@fractalsynapse/treeseed/ui/authoring/SectionDiff';
import { MeasureChangeRows, type TargetChange } from './MeasureChangeRows.tsx';

export { SectionChangeCount } from '@fractalsynapse/treeseed/ui/authoring/SectionDiff';

export function SectionDiff({ sectionTargets, ...props }: Omit<ComponentProps<typeof Comparison>, 'sectionAnnotation'> & {
  sectionTargets?: ReadonlyMap<number, readonly TargetChange[]>;
}) {
  return <Comparison {...props} sectionAnnotation={(index) => {
    const targets = sectionTargets?.get(index);
    return targets && <dl className="edition-target-changes" aria-label="Measure target changes"><MeasureChangeRows changes={targets} textRules={props.draft} /></dl>;
  }} />;
}
