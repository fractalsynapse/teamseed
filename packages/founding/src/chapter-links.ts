import { digestJson } from '../../runtime/src/idempotency.ts';
import { renderBookMarkdown } from '../../knowledge/src/reader-markdown.ts';
import { withoutSectionNumber } from './book.ts';
import { asBook } from './book-records.ts';
import { currentSection } from './configuration-records.ts';
import { exactDraft } from './draft-history.ts';
import { draftValidation } from './draft-sections.ts';
import { sectionText } from './section-layout.ts';
import type { FoundingChamber } from './model.ts';
import type { FoundingBook, BookSection, ChamberLinkIssue, SectionLink } from './redesign-model.ts';
import type { FoundingDb } from './records.ts';

function outline(book: FoundingBook, id: string) {
  const root = book.sections.find(entry => entry.id === id);
  if (!root) return undefined;
  const members = new Set([id]);
  const rows = [root];
  for (const entry of book.sections) {
    if (entry.parentId && members.has(entry.parentId)) {
      rows.push(entry);
      members.add(entry.id);
    }
  }
  return digestJson(rows.map(entry => [entry.id, entry.parentId, entry.title, withoutSectionNumber(sectionText(book.bodyMarkdown, entry))]));
}

const linkKey = (link: SectionLink) => link.bylawsDraftId + '/' + link.sectionId;

export async function checkedChambers(db: FoundingDb, workspace: string, input: FoundingChamber[], previous: FoundingChamber[],
  book: FoundingBook | undefined, draftId: string | null) {
  const cached = new Map<string, FoundingBook>();
  async function carry(link: SectionLink, prior: Set<string>) {
    if (currentSection(book, draftId, link)) return link;
    if (!prior.has(linkKey(link))) throw draftValidation('Choose a section in the current saved bylaws.');
    if (!draftId || !book || !currentSection(book, draftId, { ...link, bylawsDraftId: draftId })) return link;
    let old = cached.get(link.bylawsDraftId);
    if (!old) {
      old = asBook((await exactDraft(db, workspace, 'bylaws', link.bylawsDraftId)).document);
      cached.set(link.bylawsDraftId, old);
    }
    return outline(old, link.sectionId) === outline(book, link.sectionId) ? { ...link, bylawsDraftId: draftId } : link;
  }
  const result: FoundingChamber[] = [];
  for (const chamber of input) {
    const old = previous.find(item => item.class === chamber.class);
    const links = chamber.bylawSections ?? [];
    if (new Set(links.map(link => link.sectionId)).size !== links.length) throw draftValidation('Choose each linked section once.');
    const prior = new Set(old?.bylawSections?.map(linkKey));
    const bylawSections = await Promise.all(links.map(link => carry(link, prior)));
    const { admission, ...fields } = chamber;
    const selected = admission && bylawSections.find(link => link.sectionId === admission.bylawSection.sectionId);
    if (admission && (!selected || !links.some(link => linkKey(link) === linkKey(admission.bylawSection)))) {
      throw draftValidation('Choose one of this chamber’s linked sections for admissions.');
    }
    result.push({ ...fields, ...(bylawSections.length > 0 && { bylawSections }), ...(admission && selected && {
      admission: { ...admission, bylawSection: selected },
    }) });
  }
  return result;
}

export function linkIssues(chambers: FoundingChamber[], book: FoundingBook | undefined, draftId: string | null): ChamberLinkIssue[] {
  return chambers.flatMap(chamber => (chamber.bylawSections ?? []).flatMap<ChamberLinkIssue>(savedLink => {
    if (currentSection(book, draftId, savedLink)) return [];
    const currentLink = draftId ? { ...savedLink, bylawsDraftId: draftId } : null;
    return currentLink && currentSection(book, draftId, currentLink)
      ? [{ class: chamber.class, reason: 'section_changed' as const, savedLink, currentLink }]
      : [{ class: chamber.class, reason: 'section_removed' as const, savedLink }];
  }));
}

export function officialAnchor(book: FoundingBook, section: BookSection) {
  const heading = renderBookMarkdown(book.bodyMarkdown).headings.find(entry => entry.title === section.label);
  if (!heading) throw draftValidation('The exact bylaw section could not be rendered.');
  return heading.id;
}
