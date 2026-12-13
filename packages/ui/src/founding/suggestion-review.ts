import type { DraftContent, DraftSection } from '../../../founding/src/draft-model.ts';
import { decodeBody, encodeBody, sectionLayout } from '../../../founding/src/section-layout.ts';

type Part = { id: string; label: string; text: string };
export type SuggestionChange = { id: string; label: string; base: string; current: string; suggestion: string; conflict: boolean };
export type PickedWording = 'keep' | 'use' | 'combine';

function parts(content?: DraftContent): Part[] {
  if (!content) return [];
  const bytes = encodeBody(content.bodyMarkdown);
  return content.sections.map(section => ({ id: section.id, label: section.label, text: decodeBody(bytes.subarray(section.startByte, section.endByte)) }));
}

// Carry identifiable sections through edits made in the browser before a save.
export function workingContent(body: string, previous?: DraftContent): DraftContent {
  const layout = sectionLayout(body);
  const old = Map.groupBy(previous?.sections ?? [], row => row.label);
  const next = Map.groupBy(layout, row => row.label);
  const ids = new Map<number, string>();
  const sections = layout.map(({ parentPosition, level: _, ...range }): DraftSection => {
    const found = old.get(range.label);
    const parentId = parentPosition ? ids.get(parentPosition) ?? null : null;
    const id = found?.length === 1 && next.get(range.label)?.length === 1 && found[0].parentId === parentId
      ? found[0].id : `working_${range.position}`;
    ids.set(range.position, id);
    return { ...range, id, parentId, sha256: '' };
  });
  return { title: previous?.title ?? '', summary: previous?.summary ?? '', bodyMarkdown: body, sections };
}

export function suggestionChanges(base: DraftContent | undefined, current: DraftContent | undefined, suggestion: DraftContent): SuggestionChange[] {
  const from = new Map(parts(base).map(part => [part.id, part]));
  const actual = new Map(parts(current).map(part => [part.id, part]));
  const proposed = new Map(parts(suggestion).map(part => [part.id, part]));
  function insertions(book: Map<string, Part>) {
    const locations = new Map<string, string | null>();
    let preceding: string | null = null;
    for (const id of book.keys()) {
      if (from.has(id)) preceding = id;
      else locations.set(id, preceding);
    }
    return locations;
  }
  const currentInserts = new Set(insertions(actual).values());
  const proposedInserts = insertions(proposed);
  return [...new Set([...proposed.keys(), ...from.keys()])].flatMap(id => {
    const previous = from.get(id)?.text ?? '';
    const next = proposed.get(id)?.text ?? '';
    const now = actual.get(id)?.text ?? '';
    if (previous === next || now === next) return [];
    const anchor = proposedInserts.get(id);
    const anchorConflict = anchor !== undefined && (currentInserts.has(anchor) || (anchor !== null && !actual.has(anchor)));
    return [{ id, label: (proposed.get(id) ?? from.get(id))!.label, base: previous, current: now, suggestion: next,
      conflict: (now !== previous && now !== next) || anchorConflict }];
  });
}

export function mergeWording(current: DraftContent, suggested: DraftContent, changes: SuggestionChange[], choices: Record<string, PickedWording>,
  custom: Record<string, string>) {
  const currentParts = parts(current);
  const suggestedParts = parts(suggested);
  const applied = new Map<string, string>();
  for (const change of changes) {
    const selected = choices[change.id] ?? 'keep';
    if (selected === 'use') applied.set(change.id, change.suggestion);
    if (selected === 'combine') applied.set(change.id, custom[change.id] ?? change.current);
  }
  const result = currentParts.flatMap(part => {
    const text = applied.get(part.id) ?? part.text;
    return text ? [{ ...part, text }] : [];
  });
  const existing = new Set(currentParts.map(row => row.id));
  for (const [index, part] of suggestedParts.entries()) {
    const text = applied.get(part.id);
    if (!text || existing.has(part.id)) continue;
    const previous = new Set(suggestedParts.slice(0, index).map(row => row.id));
    const after = result.findLastIndex(row => previous.has(row.id));
    result.splice(after + 1, 0, { ...part, text });
  }
  for (const [id, text] of applied) {
    if (!text || existing.has(id) || result.some(row => row.id === id)) continue;
    result.push({ id, text, label: changes.find(row => row.id === id)?.label ?? 'Section' });
  }
  const bodyMarkdown = result.map(part => part.text).join('');
  const layout = sectionLayout(bodyMarkdown);
  const matches = layout.length === result.length;
  return { bodyMarkdown, bindings: matches ? result.flatMap(({ id }, index) => existing.has(id) && id.startsWith('clause_')
    ? [{ sectionId: id, position: index + 1 }] : []) : [] };
}
