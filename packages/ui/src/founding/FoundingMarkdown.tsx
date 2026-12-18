import { useEffect, useId, useRef, useState } from 'react';
import { diffWordsWithSpace, type Change } from 'diff';
import { MarkdownEditor } from '@fractalsynapse/treeseed/ui/authoring/MarkdownEditor';
import { WordingPair } from './DraftReader.tsx';

const openIcon = 'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5';
const closeIcon = 'M3 8h5V3m13 5h-5V3M3 16h5v5m13-5h-5v5';
export function FoundingMarkdown({ label, value, before, update, savedDraftNumber, fullHeader, placeholder = 'Write here…' }: {
  label: string; value: string; before?: string; update: (text: string) => void; savedDraftNumber?: number;
  fullHeader?: { heading: React.ReactNode; fields: React.ReactNode }; placeholder?: string;
}) {
  const id = useId();
  const [changes, setChanges] = useState(false);
  const [full, setFull] = useState(false);
  const expandSection = Boolean(fullHeader);
  const toggle = useRef<HTMLButtonElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const returnScroll = useRef(0);
  function exit() {
    setFull(false);
    requestAnimationFrame(() => {
      window.scrollTo(0, returnScroll.current);
      toggle.current?.focus({ preventScroll:true });
    });
  }
  useEffect(() => {
    if (!full) return;
    const original = document.body.style.overflow;
    if (expandSection) window.scrollTo(0,0);
    else document.body.style.overflow = 'hidden';
    function key(event: KeyboardEvent) {
      if (event.defaultPrevented) return;
      if (event.key === 'Escape') { event.preventDefault(); exit(); }
      if (event.key !== 'Tab') return;
      const focusable = [...(root.current?.querySelectorAll<HTMLElement>('button:not(:disabled), [href], input, select, textarea, [contenteditable=true]') ?? [])]
        .filter(element => element.getClientRects().length > 0 && element.tabIndex >= 0);
      const next = event.shiftKey && document.activeElement === focusable[0] ? focusable.at(-1)
        : !event.shiftKey && document.activeElement === focusable.at(-1) ? focusable[0] : undefined;
      if (next) { event.preventDefault(); next.focus(); }
    }
    window.addEventListener('keydown', key);
    return () => { document.body.style.overflow = original; window.removeEventListener('keydown', key); };
  }, [full, expandSection]);
  const size = full ? 'Exit full screen' : 'Open full screen';
  return <div ref={root} className={'founding-mdx editor' + (full ? ' founding-mdx-full' : '') + (full && fullHeader ? ' section-full' : '')}
    role={full ? 'dialog' : undefined}
    aria-modal={full ? true : undefined} aria-label={full ? label : undefined}>
    <div className={full && fullHeader ? 'full-frame' : undefined}>
    {full && (fullHeader?.heading ?? <h3>{label}</h3>)}
    <div className={full && fullHeader ? 'panel stack full-fields' : undefined}>
    {full && fullHeader?.fields}
    <div className="editor-tabs"><div className="editor-nav"><div role="tablist" aria-label={label + ' view'} onKeyDown={event => {
      if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      event.preventDefault(); setChanges(!changes);
      root.current?.querySelectorAll<HTMLButtonElement>('[role=tab]')[changes ? 0 : 1]?.focus();
    }}>
      <button type="button" role="tab" aria-selected={!changes} aria-controls={id + '-edit'} id={id + '-edit-tab'} tabIndex={changes ? -1 : 0}
        onClick={() => setChanges(false)}>Edit</button>
      <button type="button" role="tab" aria-selected={changes} aria-controls={id + '-changes'} id={id + '-changes-tab'} tabIndex={changes ? 0 : -1}
        onClick={() => setChanges(true)}>Changes</button></div>
      <button type="button" className="editor-size" ref={toggle} aria-label={size} title={size} onClick={() => {
        if (full) exit();
        else { returnScroll.current = window.scrollY; setFull(true); }
      }}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={full ? closeIcon : openIcon} /></svg>
      </button></div>
    <span id={id + '-label'} className="setup-sr-only">{label}</span>
    <div role="tabpanel" id={id + '-edit'} aria-labelledby={id + '-edit-tab'} hidden={changes}>
      <MarkdownEditor initial={value} onChange={update} labelId={id + '-label'} sourceLabel={label + ' Markdown'} placeholder={placeholder} compact />
    </div>
    <div role="tabpanel" id={id + '-changes'} aria-labelledby={id + '-changes-tab'} className="editor-comparison" hidden={!changes}>
      {before === undefined ? <p>New section</p> : before === value ? <p>No changes</p> :
        <WordChanges before={before} after={value} label={savedDraftNumber ? 'Saved in Draft ' + savedDraftNumber : 'Saved wording'} />}
    </div>
    </div>
    </div>
    </div>
  </div>;
}

function WordChanges({ before, after, label }: { before:string; after:string; label:string }) {
  const changes = diffWordsWithSpace(before, after);
  const lead = changes[0]?.added || changes[0]?.removed ? 0 : changes[0]?.value.length ?? 0;
  const last = changes.at(-1);
  const tail = last?.added || last?.removed ? 0 : last?.value.length ?? 0;
  const excerpts = [before,after].map(text => {
    const end = text.length - tail;
    const sentences = [...new Intl.Segmenter(undefined,{granularity:'sentence'}).segment(text)];
    return sentences.filter(({segment,index}) => index <= end && index + segment.length > lead)
      .map(({segment}) => segment).join('').trim();
  });
  const edits = phraseChanges(diffWordsWithSpace(excerpts[0],excerpts[1]));
  const count = edits.filter((part,index) => changedPart(part) && !changedPart(edits[index - 1])).length;
  const compared = label === 'Saved wording' ? label.toLowerCase() : label.replace('Saved in','saved');
  return <div className="stack diff-stack">
    <div><h3>{`${count} wording ${count === 1 ? 'change' : 'changes'}`}</h3><p>{`Compared with ${compared} · Unsaved edit`}</p></div>
    <WordingPair oldLabel={label} newLabel="Your edits" before={excerpts[0]} after={excerpts[1]} edits={edits} />
    {(excerpts[0] !== before.trim() || excerpts[1] !== after.trim()) && <details className="fold"><summary>Read the full clause</summary>
      <WordingPair oldLabel={label} newLabel="Your edits" before={before} after={after} /></details>}
  </div>;
}

const changedPart = (part?: Change) => Boolean(part?.added || part?.removed);

// Keep adjacent edits in the same phrase together in the founder-facing comparison.
function phraseChanges(parts: Change[]) {
  const result: Change[] = [];
  let group: Change[] = [];
  function flush() {
    if (!group.length) return;
    const before = group.filter(part => !part.added).map(part => part.value).join('');
    const after = group.filter(part => !part.removed).map(part => part.value).join('');
    if (before) result.push({count:before.length,value:before,added:false,removed:true});
    if (after) result.push({count:after.length,value:after,added:true,removed:false});
    group = [];
  }
  for (const [index, part] of parts.entries()) {
    if (changedPart(part) || (group.length && /^\s*[\p{L}\p{N}]+\s*$/u.test(part.value) && changedPart(parts[index+1]))) group.push(part);
    else { flush(); result.push(part); }
  }
  flush();
  return result;
}
