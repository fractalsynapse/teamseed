import { characterizeIndex, roman } from '../../../founding/src/book.ts';
import type { DraftSection } from '../../../founding/src/draft-model.ts';
import type { BookSection, FoundingBook } from '../../../founding/src/redesign-model.ts';
import { encodeBody, sectionText } from '../../../founding/src/section-layout.ts';

export type Entry = Pick<BookSection, 'entryKind' | 'id' | 'parentId' | 'title' | 'displayNumber'> & { text: string };
export const entriesFrom = (book?: { bodyMarkdown: string; sections: DraftSection[] }) => book ?
  characterizeIndex(book.sections).map(({ entryKind, id, parentId, title, displayNumber, ...range }): Entry =>
    ({ entryKind, id, parentId, title, displayNumber, text: sectionText(book.bodyMarkdown, range) })) : [];
const trailing = (text: string) => text.match(/\s*$/)?.[0] ?? '';
const titleLine = (entry: Entry) => entry.entryKind === 'article'
  ? '## Article ' + entry.displayNumber + '. ' + (entry.title || 'Untitled article')
  : '**' + entry.displayNumber + ' ' + (entry.title || 'Untitled section') + '.**';
const marker = /^(#{1,6}\s[^\n]*|\*\*\d+(?:\.\d+)+\s+[^\n]+?\*\*)/;
export const wording = (entry: Entry) => ['article', 'section'].includes(entry.entryKind)
  ? entry.text.replace(marker, '').trimStart().trimEnd() : entry.text.trimEnd();

export function rewrite(entry: Entry, title: string | null = entry.title, text: string = wording(entry), number = entry.displayNumber): Entry {
  const next = { ...entry, title, displayNumber: number };
  const ending = trailing(entry.text) || '\n\n';
  if (['preamble', 'notes', 'unclassified'].includes(entry.entryKind)) return { ...next, text: text.trimEnd() + ending };
  const separator = entry.entryKind === 'article' ? '\n\n' : ' ';
  return { ...next, text: titleLine(next) + (text.trim() ? separator + text.trimEnd() : '') + ending };
}

function group(book: Entry[], root: Entry) {
  const ids = new Set([root.id]);
  for (const row of book) if (row.parentId && ids.has(row.parentId)) ids.add(row.id);
  return book.filter(row => ids.has(row.id));
}

function renumberChildren(book: Entry[], parentId: string, prefix: string): Entry[] {
  const siblings = book.filter(entry => entry.parentId === parentId && entry.entryKind === 'section');
  let next = book;
  for (const [index, entry] of siblings.entries()) {
    const number = prefix + '.' + (index + 1);
    if (entry.displayNumber !== number) next = next.map(item => item.id === entry.id ? rewrite(item, item.title, wording(item), number) : item);
    next = renumberChildren(next, entry.id, number);
  }
  return next;
}

export function reorderBook(book: Entry[], parent: string | null, ordered: Entry[]) {
  const branches = ordered.map(entry => group(book, entry));
  const moved = new Set(branches.flatMap(branch => branch.map(entry => entry.id)));
  const first = book.findIndex(entry => moved.has(entry.id));
  if (first < 0) return book;
  const arranged = [...book.slice(0, first), ...branches.flat(), ...book.slice(first).filter(entry => !moved.has(entry.id))];
  if (parent) {
    const owner = book.find(entry => entry.id === parent);
    return owner?.displayNumber ? renumberChildren(arranged, parent, owner.displayNumber.replace(/^[IVXLCDM]+$/, () =>
      String(arranged.filter(entry => entry.entryKind === 'article').findIndex(entry => entry.id === parent) + 1))) : arranged;
  }
  let result = arranged;
  for (const [index, article] of ordered.entries()) {
    const number = roman(index + 1);
    if (article.displayNumber !== number) result = result.map(item => item.id === article.id ? rewrite(item, item.title, wording(item), number) : item);
    result = renumberChildren(result, article.id, String(index + 1));
  }
  return result;
}

export function insertBookSection(book: Entry[], kind: 'article' | 'section', article?: Entry, selected?: Entry) {
  const id = 'clause_' + crypto.randomUUID();
  const parentId = kind === 'article' ? null : article?.id ?? null;
  const markerIndex = kind === 'article'
    ? book.findIndex(entry => entry.entryKind === 'notes')
    : Math.max(...group(book, selected?.parentId === article?.id ? selected! : article!).map(entry => book.indexOf(entry))) + 1;
  const index = markerIndex < 0 ? book.length : markerIndex;
  const entry = rewrite({ entryKind: kind, id, title: '', parentId, text: '', displayNumber: kind === 'article' ? 'I' : '1.1' });
  const next = [...book.slice(0, index), entry, ...book.slice(index)];
  const siblings = next.filter(row => row.entryKind === kind && row.parentId === parentId);
  return { id, entries: reorderBook(next, parentId, siblings) };
}

export const removeBookSection = (book: Entry[], entry: Entry) => {
  const removed = new Set(group(book, entry).map(row => row.id));
  const next = book.filter(row => !removed.has(row.id));
  return reorderBook(next, entry.parentId, next.filter(row => row.parentId === entry.parentId && row.entryKind === entry.entryKind));
};

export async function serializeBook(title: string, entries: Entry[]): Promise<FoundingBook> {
  let offset = 0;
  const sections = await Promise.all(entries.map(async ({ text, ...entry }, index) => {
    const bytes = encodeBody(text);
    const startByte = offset;
    offset += bytes.length;
    const endByte = offset;
    const sha256 = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(byte => byte.toString(16).padStart(2, '0')).join('');
    const label = entry.entryKind === 'article' ? titleLine({ ...entry, text }).slice(3)
      : entry.entryKind === 'section' ? entry.displayNumber + ' ' + entry.title : entry.title ?? 'Opening text';
    return { ...entry, label: label.slice(0, 240), position: index + 1, startByte, endByte, sha256 };
  }));
  return { title, sections, bodyMarkdown: entries.map(entry => entry.text).join('') };
}
