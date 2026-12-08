import { useState, type ReactNode, type RefObject } from 'react';
import { renderBookMarkdown } from '../../../knowledge/src/reader-markdown.ts';
import type { BookEdition } from '../../../knowledge/src/projection.ts';
import { SectionChangeCount, SectionDiff } from './SectionDiff.tsx';
import type { compareSections } from './book-sections.ts';

export function DraftReplacementComparison({ previous, wording, changes, heading, edit, confirm, rationale,
  updateRationale, keep, error, structuredChanges }: {
  previous: BookEdition;
  wording: string;
  changes: ReturnType<typeof compareSections>;
  heading: RefObject<HTMLHeadingElement | null>;
  edit: () => void;
  confirm: ReactNode;
  rationale: string;
  updateRationale: (value: string) => void;
  keep: string;
  error: string;
  structuredChanges?: ReactNode;
}) {
  const [full, setFull] = useState(false);
  return <section className="draft-full-comparison replacement-comparison" aria-label="Replace candidate">
    <div className="draft-review">
      <header><h2 ref={heading} tabIndex={-1}>{full ? previous.title : 'Review changes'}</h2>
        {full ? <p>Replacement draft</p> : <SectionChangeCount changes={changes} omitZero />}
      </header>
      <div className="replacement-compare-controls">
        <div role="group" aria-label="Candidate view">
          <button type="button" aria-pressed={!full} onClick={() => setFull(false)}>Changes only</button>
          <button type="button" aria-pressed={full} onClick={() => setFull(true)}>Full document</button>
        </div>
        <div>
          <a href={previous.path}>{`Previous candidate · v${previous.number}`}</a>
          <button className="replacement-edit" type="button" onClick={edit}>Back to editing</button>
        </div>
      </div>
      {full ? <article className="replacement-wording" aria-label="Full replacement draft"
        dangerouslySetInnerHTML={{ __html: renderBookMarkdown(wording, 'replacement-', { sectionNumbers: true }).html }} />
        : <>{structuredChanges}<SectionDiff changes={changes} baseNumber={previous.number} candidateLabel="Draft" proposal previousCandidate /></>}
    </div>
    <section className="draft-stage positive replacement-confirmation" aria-label="Confirm replacement">
      <div><h2>Switch deliberation to the replacement?</h2><p>{`Earlier arguments remain with v${previous.number}.`}</p></div>
      <label>What changed for members?<textarea rows={2} maxLength={8000} value={rationale}
        onChange={(event) => updateRationale(event.target.value)} /></label>
      <div className="draft-stage-actions">{confirm}<a href={keep}>{`Keep v${previous.number} in deliberation`}</a></div>
      {error && <p role="alert">{error}</p>}
    </section>
  </section>;
}
