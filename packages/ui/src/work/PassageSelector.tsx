import { useEffect, useId, useRef, useState } from 'react';
import type { PassageAnchor } from '../../../knowledge/src/reader-markdown.ts';

export type PassageSource = Pick<PassageAnchor, 'sourceType' | 'sourceId' | 'versionId'>;
export type PassageSection = { id: string; title: string; text: string };

function offsetWithin(block: HTMLElement, node: Node, offset: number) {
  const prefix = document.createRange();
  prefix.setStart(block, 0);
  prefix.setEnd(node, offset);
  let length = [...prefix.toString()].length;
  for (const lineBreak of block.querySelectorAll('br')) {
    const parent = lineBreak.parentNode;
    if (parent && prefix.comparePoint(parent, [...parent.childNodes].indexOf(lineBreak) + 1) === 0) length++;
  }
  return Number(block.dataset.readerStart) + length;
}

function nearestBlock(node: Node) {
  return (node instanceof Element ? node : node.parentElement)?.closest<HTMLElement>('[data-reader-section]');
}

export function PassageSelector({ source, sections, button, onChoose }: {
  source: PassageSource; sections: PassageSection[]; button: string; onChoose: (selection: PassageAnchor) => void;
}) {
  const control = useRef<HTMLDivElement>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const sectionLabel = useId();
  const [manualSection, setManualSection] = useState(sections[0]?.id ?? '');
  const [selection, setSelection] = useState<PassageAnchor>();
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
      setSelection(passage || undefined);
      setError(passage ? '' : 'Select up to 2,000 characters within a single section.');
    };
    document.addEventListener('selectionchange', handleSelection);
    return () => document.removeEventListener('selectionchange', handleSelection);
  }, [source, sections]);

  function chooseManual() {
    const field = textarea.current;
    if (!field) return;
    const start = [...field.value.slice(0, field.selectionStart)].length;
    const end = [...field.value.slice(0, field.selectionEnd)].length;
    const passage = create(manualSection, start, end);
    if (passage) { setError(''); onChoose(passage); }
    else setError('Select up to 2,000 characters within a single section.');
  }

  return <div ref={control}>
    {selection && <button className="secondary-action" type="button" onClick={() => onChoose(selection)}>{button}</button>}
    <details>
      <summary>Choose a passage</summary>
      <label htmlFor={sectionLabel}>Section text</label>
      <select value={manualSection} onChange={(event) => setManualSection(event.target.value)} aria-label="Section">
        {sections.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
      </select>
      <p>Select wording in the text below, then use the button.</p>
      <textarea id={sectionLabel} ref={textarea} rows={5} value={sections.find(({ id }) => id === manualSection)?.text ?? ''} readOnly />
      <button className="secondary-action" type="button" onClick={chooseManual}>{button}</button>
    </details>
    {error && <p role="status">{error}</p>}
  </div>;
}
