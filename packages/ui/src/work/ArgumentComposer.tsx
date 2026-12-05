import { useEffect, useState, type FormEvent } from 'react';
import type { PassageAnchor } from '../../../knowledge/src/reader-markdown.ts';
import type { Evidence } from '../../../governance/src/argument-records.ts';
import { PassageSelector, type PassageSection, type PassageSource } from './PassageSelector.tsx';
import { useBrowserOperation } from './useBrowserOperation.ts';

type EvidenceChoice = { label: string; target: Evidence };
export type ArgumentComposition = { endpoint: string; csrf: string; candidateVersionId: string; next: string;
  sourceTitle?: string; evidenceChoices?: EvidenceChoice[] };
export type PassageTarget = { path: string; title: string };
export type PassageEdition = { source: PassageSource; sections: PassageSection[]; label: string };
type Position = 'support' | 'oppose';

export function EditionPassageHandoff({ source, sections, targets }: PassageEdition & { targets: PassageTarget[] }) {
  const [anchor, setAnchor] = useState<PassageAnchor>();
  const [selected, setSelected] = useState(targets[0]?.path);
  function destination(position: Position) {
    if (!anchor || !selected) return;
    return `${selected}#${new URLSearchParams({ compose: position, edition: source.versionId,
      section: anchor.sectionId, start: String(anchor.start), end: String(anchor.end) })}`;
  }
  return <div className="passage-composer">
    <PassageSelector source={source} sections={sections} button="Use selected wording" onChoose={setAnchor} />
    {anchor && <>
      <blockquote>{anchor.quote}</blockquote>
      {targets.length > 1 && <label>Proposal
        <select value={selected} onChange={(event) => setSelected(event.target.value)}>
          {targets.map(({ path, title }) => <option key={path} value={path}>{title}</option>)}
        </select>
      </label>}
      <div className="command-actions">
        <a className="secondary-action" href={destination('support')}>Argue for this wording</a>
        <a className="secondary-action" href={destination('oppose')}>Argue against this wording</a>
      </div>
    </>}
  </div>;
}

export function ArgumentPassageHandoff({ editions, composition }: { editions: PassageEdition[]; composition: ArgumentComposition }) {
  const [draft, setDraft] = useState<{ anchor: PassageAnchor; position: Position; label: string }>();
  useEffect(() => {
    const input = new URLSearchParams(window.location.hash.slice(1));
    const position = input.get('compose');
    if (position !== 'support' && position !== 'oppose') return;
    const edition = editions.find(({ source }) => source.versionId === input.get('edition'));
    const section = edition?.sections.find(({ id }) => id === input.get('section'));
    const start = Number(input.get('start'));
    const end = Number(input.get('end'));
    if (!section || !edition || !Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end <= start || end - start > 2000) return;
    const characters = [...section.text];
    if (end > characters.length) return;
    const quote = characters.slice(start, end).join('');
    if (quote.trim()) setDraft({ position, label: edition.label, anchor: { ...edition.source, sectionId: section.id, start, end, quote } });
  }, [editions]);
  if (!draft) return null;
  return <section className="proposal-panel" aria-label="Argument from a passage">
    <h2>{draft.position === 'support' ? 'Argue for this wording' : 'Argue against this wording'}</h2>
    <blockquote>{draft.anchor.quote}<footer>{draft.label}</footer></blockquote>
    <ArgumentComposer {...composition} position={draft.position} anchor={draft.anchor} cancel={() => {
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
      setDraft(undefined);
    }} />
  </section>;
}

export function PassageArgumentComposer({ source, sections, ...composition }: ArgumentComposition & { source: PassageSource; sections: PassageSection[] }) {
  const [anchor, setAnchor] = useState<PassageAnchor>();
  const [position, setPosition] = useState<'support' | 'oppose'>();
  return <div className="passage-composer">
    <PassageSelector source={source} sections={sections} button="Use selected wording" onChoose={(selection) => setAnchor(selection)} />
    {anchor && <>
      <blockquote>{anchor.quote}<footer>{composition.sourceTitle}</footer></blockquote>
      {!position && <div className="command-actions">
        <button className="secondary-action" type="button" onClick={() => setPosition('support')}>Argue for this wording</button>
        <button className="secondary-action" type="button" onClick={() => setPosition('oppose')}>Argue against this wording</button>
      </div>}
      {position && <ArgumentComposer {...composition} position={position} anchor={anchor} cancel={() => {
        setAnchor(undefined);
        setPosition(undefined);
      }} />}
    </>}
  </div>;
}

export function ArgumentComposer({ endpoint, csrf, candidateVersionId, position, next, evidenceChoices, anchor, cancel }:
  ArgumentComposition & { position: Position; anchor?: PassageAnchor; cancel?: () => void }) {
  const { submit, busy, error } = useBrowserOperation(csrf);
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const choice = values.get('evidence');
    const evidence = choice ? evidenceChoices?.[Number(choice)]?.target : undefined;
    void submit(endpoint, { candidateVersionId, position, title: values.get('title'), bodyMarkdown: values.get('body'), evidence: evidence ? [evidence] : [], anchor }, () => {
      window.location.assign(next);
    });
  }
  return <form className="record-command" onSubmit={save}>
    <label>Argument title<input name="title" maxLength={240} required /></label>
    <label>Your argument<textarea name="body" rows={8} maxLength={262144} required /></label>
    {evidenceChoices?.length ? <label>Evidence edition<select name="evidence">
      <option value="">No additional evidence</option>
      {evidenceChoices.map(({ label }, index) => <option key={index} value={index}>{label}</option>)}
    </select></label> : null}
    {error && <p role="alert">{error}</p>}
    <div className="command-actions">
      <button className="primary-action" type="submit" disabled={busy}>{busy ? 'Posting…' : 'Post argument'}</button>
      {cancel && <button type="button" className="secondary-action" onClick={cancel}>Cancel</button>}
    </div>
  </form>;
}
