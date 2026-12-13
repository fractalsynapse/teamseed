import { characterizeIndex } from './book.ts';
import { bylawDigest } from './admissions.ts';
import { draftValidation, indexDraftSections } from './draft-sections.ts';
import { encodeBody, sectionLayout, sectionText } from './section-layout.ts';
import type { DraftContent, Snapshot } from './draft-model.ts';
import type { FoundingBook, ImportInput, ImportPreview } from './redesign-model.ts';

export const asBook = (document: DraftContent): FoundingBook => ({
  title: document.title, bodyMarkdown: document.bodyMarkdown, sections: characterizeIndex(document.sections),
});

export function completeBook(book: FoundingBook) {
  return book.sections.some(section => section.entryKind === 'article' &&
    (sectionText(book.bodyMarkdown, section).trim().includes('\n') || book.sections.some(entry => entry.parentId === section.id)));
}

export function validateBook(book: FoundingBook, previous?: FoundingBook) {
  if (!book.title.trim() || !book.bodyMarkdown.trim()) throw draftValidation('Enter a title and wording for the bylaws.');
  const bytes = encodeBody(book.bodyMarkdown);
  const ids = new Map<string, FoundingBook['sections'][number]>();
  const markers = new Map(sectionLayout(book.bodyMarkdown).map(range => [range.startByte, range]));
  let end = 0;
  for (const [index, section] of book.sections.entries()) {
    const parent = section.parentId ? ids.get(section.parentId) : undefined;
    const invalidRange = section.startByte !== end || section.endByte <= end || section.endByte > bytes.length ||
      (section.endByte < bytes.length && (bytes[section.endByte] & 0xC0) === 0x80);
    if (invalidRange || section.position !== index + 1 || ids.has(section.id) || (section.parentId && !parent)) {
      throw draftValidation('Review the order and boundaries of the bylaw sections.');
    }
    const wording = sectionText(book.bodyMarkdown, section);
    if (section.sha256 !== bylawDigest(wording)) throw draftValidation('A section fingerprint no longer matches its wording.');
    const match = markers.get(section.startByte);
    if (section.entryKind === 'article' || section.entryKind === 'section') {
      const isArticle = section.entryKind === 'article';
      if (!section.title?.trim() || !section.displayNumber || !match ||
        (isArticle ? Boolean(parent) || !match.label.startsWith('Article ' + section.displayNumber + '.')
          : !parent || !['article', 'section'].includes(parent.entryKind) || !match.label.startsWith(section.displayNumber + ' '))) {
        throw draftValidation('Use a title and number that match the position of each article or section.');
      }
    } else if (section.entryKind === 'unclassified' || (section.entryKind === 'preamble' && (parent || index > 0))
      || (section.entryKind === 'notes' && parent && parent.entryKind !== 'notes')) {
      throw draftValidation('Review unclassified wording and drafting notes before saving.');
    }
    const old = previous?.sections.find(entry => entry.id === section.id);
    if (old && old.entryKind !== section.entryKind && old.entryKind !== 'unclassified' && old.entryKind !== 'notes') {
      throw draftValidation('Keep a section ID attached to the same kind of entry.');
    }
    ids.set(section.id, section);
    end = section.endByte;
  }
  if (end !== bytes.length) throw draftValidation('The section outline must cover the full bylaws.');
}

export function previewBook(input: ImportInput, snapshot: Snapshot | undefined, organizationName?: string): ImportPreview {
  const existing = snapshot ? asBook(snapshot.document) : undefined;
  const title = input.title ?? existing?.title ?? (/^#\s+(?!Article\s)(.+)$/m.exec(input.bodyMarkdown)?.[1]?.trim() ||
    (organizationName ? organizationName + ' bylaws' : 'Founding bylaws'));
  const same = existing?.title === title && existing.bodyMarkdown === input.bodyMarkdown;
  const candidate = same ? existing : { title, bodyMarkdown: input.bodyMarkdown,
    sections: characterizeIndex(indexDraftSections(input.bodyMarkdown, existing?.sections)) };
  const issues: ImportPreview['issues'] = candidate.sections.flatMap<ImportPreview['issues'][number]>(({ id, entryKind }) => {
    if (entryKind === 'unclassified') return [{ code: 'ambiguous_boundary', sectionId: id }];
    if (entryKind === 'preamble') return [{ code: 'review_preamble', sectionId: id }];
    if (entryKind === 'notes') return [{ code: 'review_drafting_notes', sectionId: id }];
    return [];
  });
  if (!candidate.sections.some(section => section.entryKind === 'article')) issues.unshift({ code: 'no_recognized_articles', sectionId: null });
  return { expectedRevision: input.expectedRevision, existingDraftId: snapshot?.draft.id ?? null, matchesCurrent: Boolean(same), candidate, issues,
    ...(!snapshot && input.sourceDraftNumber && { sourceDraftNumber: input.sourceDraftNumber }) };
}
