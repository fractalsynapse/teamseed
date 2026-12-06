import { diffWordsWithSpace } from 'diff';
import type { compareSections } from './book-sections.ts';

type Changes = ReturnType<typeof compareSections>;

export function SectionChangeCount({ changes }: { changes: Changes }) {
  const counts = new Map<string, number>();
  for (const { kind } of changes) counts.set(kind, (counts.get(kind) ?? 0) + 1);
  return <p className="section-change-summary">{changes.length
    ? <><strong>{changes.length} {changes.length === 1 ? 'section' : 'sections'} affected</strong>
      {' · '}{['Changed', 'Added', 'Removed', 'Moved'].map((kind) => `${counts.get(kind) ?? 0} ${kind.toLowerCase()}`).join(' · ')}</>
    : 'No changes to the document text.'}</p>;
}

export function SectionDiff({ changes, baseNumber, candidateLabel = 'Draft' }: {
  changes: Changes; baseNumber?: number; candidateLabel?: string;
}) {
  if (!changes.length) return null;
  return <div className="edition-diff">
    <details open><summary>Jump to a section</summary><nav aria-label="Changed sections">
      {changes.map((change, index) => <a key={index} href={`#change-${index + 1}`}>{change.label}
        <span className={`section-kind ${change.kind.toLowerCase()}`}>{change.kind}</span></a>)}
    </nav></details>
    <div>{changes.map((change, index) => {
      const parts = diffWordsWithSpace(change.before, change.after, { maxEditLength: 12000 });
      return <section className="edition-change" data-kind={change.kind.toLowerCase()} id={`change-${index + 1}`} key={index}>
        <header><h3>{change.label}</h3><span className={`section-kind ${change.kind.toLowerCase()}`}>{change.kind}</span></header>
        {(change.beforeNumber || change.afterNumber) && <p className="edition-position">
          {change.kind !== 'Added' && change.beforeNumber && `Section ${change.beforeNumber}${baseNumber ? ` in v${baseNumber}` : ' in base'}`}
          {change.beforeNumber && change.afterNumber && ' → '}
          {change.kind !== 'Removed' && change.afterNumber && `Section ${change.afterNumber} in ${candidateLabel.replace('Candidate · ', '')}`}
        </p>}
        {change.kind === 'Moved' ? <div className="edition-excerpt"><span>Same wording in both editions</span><p>{change.after}</p></div>
          : <div className={`edition-columns ${change.kind === 'Changed' ? 'paired' : ''}`}>
            {change.kind !== 'Added' && <div className="edition-excerpt"><span>Base{baseNumber ? ` · v${baseNumber}` : ''}</span>
              <p>{parts ? parts.filter(({ added }) => !added).map((part, partIndex) => part.removed ? <del key={partIndex}>{part.value}</del>
                : <span key={partIndex}>{part.value}</span>) : <del>{change.before}</del>}</p>
            </div>}
            {change.kind !== 'Removed' && <div className="edition-excerpt"><span>{candidateLabel}</span>
              <p>{parts ? parts.filter(({ removed }) => !removed).map((part, partIndex) => part.added ? <ins key={partIndex}>{part.value}</ins>
                : <span key={partIndex}>{part.value}</span>) : <ins>{change.after}</ins>}</p>
            </div>}
          </div>}
      </section>;
    })}</div>
  </div>;
}
