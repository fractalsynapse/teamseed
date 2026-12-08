import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { PassageAnchor } from '../../../knowledge/src/reader-markdown.ts';

export type PassageSource = Pick<PassageAnchor, 'sourceType' | 'sourceId' | 'versionId'>;
export type PassageSection = { id: string; title: string; text: string };
type PassageAction = { label: string; choose: (selection: PassageAnchor) => void };

function offsetWithin(block: HTMLElement, node: Node, offset: number) {
  const prefix = document.createRange();
  prefix.setStart(block, 0);
  prefix.setEnd(node, offset);
  let length = [...prefix.toString()].length;
  for (const lineBreak of block.querySelectorAll('br')) {
    const parent = lineBreak.parentNode;
    if (parent && prefix.comparePoint(parent, [...parent.childNodes].indexOf(lineBreak) + 1) === 0) length++;
  }
  return Number(block.dataset.readerStart) + Math.max(0, length - Number(block.dataset.readerPrefixLength ?? 0));
}

function nearestBlock(node: Node) {
  return (node instanceof Element ? node : node.parentElement)?.closest<HTMLElement>('[data-reader-section]');
}

export function PassageSelector({ source, sections, actions, inline = false }: {
  source: PassageSource; sections: PassageSection[]; actions: PassageAction[]; inline?: boolean;
}) {
  const control = useRef<HTMLDivElement>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const sectionLabel = useId();
  const [manualSection, setManualSection] = useState(sections[0]?.id ?? '');
  const [selection, setSelection] = useState<{ passage: PassageAnchor; block?: Element }>();
  const [selectionSlot, setSelectionSlot] = useState<Element>();
  const [error, setError] = useState('');

  function create(sectionId: string, start: number, end: number) {
    const section = sections.find(({ id }) => id === sectionId);
    const quote = section ? [...section.text].slice(start, end).join('') : '';
    if (!quote.trim() || [...quote].length > 2000) return;
    return { ...source, sectionId, start, end, quote };
  }

  useEffect(() => {
    const content = control.current?.closest('[data-passage-root]')?.querySelector('[data-passage-content]');
    if (!content) return;
    const handleSelection = () => {
      const current = document.getSelection();
      if (!current?.rangeCount || current.isCollapsed) return;
      const range = current.getRangeAt(0);
      const start = nearestBlock(range.startContainer);
      const end = nearestBlock(range.endContainer);
      const section = start?.dataset.readerSection;
      if (!start || !end || !section || !content.contains(start) || !content.contains(end)) return;
      const passage = section === end.dataset.readerSection && create(section,
        offsetWithin(start, range.startContainer, range.startOffset), offsetWithin(end, range.endContainer, range.endOffset));
      const block = inline ? end.closest('p, pre, table, ul, ol, h1, h2, h3, h4, h5, h6') : null;
      setSelection(passage ? { passage, block: block && content.contains(block) ? block : undefined } : undefined);
      setError(passage ? '' : 'Select up to 2,000 characters within a single section.');
    };
    document.addEventListener('selectionchange', handleSelection);
    handleSelection();
    return () => document.removeEventListener('selectionchange', handleSelection);
  }, [source, sections, inline]);

  useEffect(() => {
    const block = selection?.block;
    if (!block) {
      setSelectionSlot(undefined);
      return;
    }
    const slot = document.createElement('div');
    slot.className = 'passage-selection-actions';
    block.after(slot);
    setSelectionSlot(slot);
    return () => slot.remove();
  }, [selection?.block]);

  function chooseManual(choose: PassageAction['choose']) {
    const field = textarea.current;
    if (!field) return;
    const start = [...field.value.slice(0, field.selectionStart)].length;
    const end = [...field.value.slice(0, field.selectionEnd)].length;
    const passage = create(manualSection, start, end);
    if (passage) { setError(''); choose(passage); }
    else setError('Select up to 2,000 characters within a single section.');
  }

  const selectButtons = selection && actions.map(({ label, choose }) => <button key={label} className="secondary-action editorial-button"
    type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => {
      choose(selection.passage);
      setSelection(undefined);
      document.getSelection()?.removeAllRanges();
    }}>{label}</button>);
  return <div ref={control}>
    {selection?.block && selectionSlot ? createPortal(selectButtons, selectionSlot) : selectButtons}
    <details>
      <summary>Choose a passage</summary>
      <label htmlFor={sectionLabel}>Section text</label>
      <select value={manualSection} onChange={(event) => setManualSection(event.target.value)} aria-label="Section">
        {sections.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
      </select>
      <p>Select wording in the text below, then use the button.</p>
      <textarea id={sectionLabel} ref={textarea} rows={5} value={sections.find(({ id }) => id === manualSection)?.text ?? ''} readOnly />
      <div className="command-actions">{actions.map(({ label, choose }) =>
        <button key={label} className="secondary-action" type="button" onClick={() => chooseManual(choose)}>{label}</button>)}</div>
    </details>
    {error && <p role="status">{error}</p>}
  </div>;
}
