import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import type { PassageAnchor } from '../../../knowledge/src/reader-markdown.ts';
import type { Evidence } from '../../../governance/src/argument-records.ts';
import { PassageSelector, type PassageSection, type PassageSource } from './PassageSelector.tsx';
import { useBrowserOperation } from './useBrowserOperation.ts';

type EvidenceChoice = { label: string; target: Evidence };
export type ArgumentComposition = { endpoint: string; csrf: string; candidateVersionId: string; next: string;
  evidenceChoices?: EvidenceChoice[] };
export type PassageTarget = { path: string; title: string };
export type PassageEdition = { source: PassageSource; sections: PassageSection[]; label: string };
type Position = 'support' | 'oppose';

function passageDestination(path: string, position: Position, anchor: PassageAnchor, from: 'proposal' | 'edition') {
  return `${path}#${new URLSearchParams({ compose: position, edition: anchor.versionId, section: anchor.sectionId,
    start: String(anchor.start), end: String(anchor.end), from })}`;
}

export function EditionPassageHandoff({ source, sections, targets }: PassageEdition & { targets: PassageTarget[] }) {
  const [anchor, setAnchor] = useState<PassageAnchor>();
  const [selected, setSelected] = useState(targets[0]?.path);
  function destination(position: Position) {
    if (!anchor || !selected) return;
    return passageDestination(selected, position, anchor, 'edition');
  }
  return <div className="passage-composer">
    <PassageSelector source={source} sections={sections} actions={[{ label: 'Use selected wording', choose: setAnchor }]} />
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

type ArgumentDraft = { position: Position; passage?: { anchor: PassageAnchor; label: string; returnPath: string } };

function draftFromLocation(editions: (PassageEdition & { path: string })[], fullPath: string): ArgumentDraft | undefined {
  const input = new URLSearchParams(window.location.hash.slice(1));
  const position = input.get('compose');
  if (position !== 'support' && position !== 'oppose') return;
  const versionId = input.get('edition');
  if (!versionId) return { position };
  const edition = editions.find(({ source }) => source.versionId === versionId);
  const section = edition?.sections.find(({ id }) => id === input.get('section'));
  const start = Number(input.get('start'));
  const end = Number(input.get('end'));
  if (!section || !edition || !Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end <= start || end - start > 2000) return;
  const characters = [...section.text];
  if (end > characters.length) return;
  const quote = characters.slice(start, end).join('');
  if (!quote.trim()) return;
  const returnPath = input.get('from') === 'proposal' ? fullPath : edition.path;
  return { position, passage: { label: `${edition.label} · ${section.title}`, returnPath: `${returnPath}#${section.id}`,
    anchor: { ...edition.source, sectionId: section.id, start, end, quote } } };
}

export function ArgumentComposePanel({ editions, composition, fullPath, candidateNumber, byline }: {
  editions: (PassageEdition & { path: string })[]; composition: ArgumentComposition; fullPath: string; candidateNumber: number; byline: string;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [draft, setDraft] = useState<ArgumentDraft>();
  useEffect(() => {
    const readLocation = () => setDraft(draftFromLocation(editions, fullPath));
    readLocation();
    window.addEventListener('hashchange', readLocation);
    return () => window.removeEventListener('hashchange', readLocation);
  }, [editions, fullPath]);
  useEffect(() => {
    if (!draft) return;
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: 'nearest' });
  }, [draft]);
  if (!draft) return null;
  const { position, passage } = draft;
  function cancel() {
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
    setDraft(undefined);
    requestAnimationFrame(() => document.querySelector<HTMLAnchorElement>(`[data-compose-position="${position}"]`)?.focus());
  }
  return <section className="proposal-panel argument-entry" id="compose-argument" aria-label={passage ? 'Argument from a passage' : 'Compose argument'}>
    <header>
      <h2 ref={heading} tabIndex={-1}>{`Argue ${position === 'support' ? 'for' : 'against'} v${candidateNumber}`}</h2>
      <p>{`Posted as ${byline}.`}</p>
    </header>
    {passage && <blockquote>{passage.anchor.quote}<footer>{passage.label}</footer></blockquote>}
    <ArgumentComposer {...composition} position={position} cancel={cancel} passage={passage} />
  </section>;
}

export function ProposalPassageActions({ source, sections, discussionPath }: { source: PassageSource; sections: PassageSection[]; discussionPath: string }) {
  const choose = (position: Position) => (anchor: PassageAnchor) => window.location.assign(passageDestination(discussionPath, position, anchor, 'proposal'));
  return <div className="passage-composer">
    <PassageSelector source={source} sections={sections} inline
      actions={[{ label: 'Argue for', choose: choose('support') }, { label: 'Argue against', choose: choose('oppose') }]} />
  </div>;
}

function ArgumentComposer({ endpoint, csrf, candidateVersionId, position, next, evidenceChoices, passage, cancel }:
  ArgumentComposition & { position: Position; passage?: ArgumentDraft['passage']; cancel: () => void }) {
  const evidenceId = useId();
  const { submit, busy, error } = useBrowserOperation(csrf);
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const choice = values.get('evidence');
    const evidence = choice ? evidenceChoices?.[Number(choice)]?.target : undefined;
    void submit(endpoint, { candidateVersionId, position, title: values.get('title'), bodyMarkdown: values.get('body'),
      evidence: evidence ? [evidence] : [], anchor: passage?.anchor }, () => {
      window.location.assign(next);
    });
  }
  return <form className="record-command" onSubmit={save}>
    <label>Title<input name="title" maxLength={240} required /></label>
    <label>Argument<textarea name="body" rows={4} maxLength={262144} required /></label>
    {evidenceChoices?.length ? <div className="argument-evidence"><label htmlFor={evidenceId}>Evidence edition (optional)</label>
      <select id={evidenceId} name="evidence">
      <option value="">No additional evidence</option>
      {evidenceChoices.map(({ label }, index) => <option key={index} value={index}>{label}</option>)}
    </select></div> : null}
    {error && <p role="alert">{error}</p>}
    <div className="command-actions">
      <button className="primary-action editorial-button" type="submit" disabled={busy}>{busy ? 'Posting…' : 'Post argument'}</button>
      {passage ? <a className="cancel-argument" href={passage.returnPath}>Cancel</a>
        : <button type="button" className="cancel-argument" onClick={cancel}>Cancel</button>}
    </div>
  </form>;
}
