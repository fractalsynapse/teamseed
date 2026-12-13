import type { DraftSection } from './draft-model.ts';
import type { BookSection, EntryKind } from './redesign-model.ts';

const articleLead = /^Article ([IVXLCDM]+)(?:[.·] ?|\s+)/i;
const sectionLead = /^\d+(?:\.\d+)+ /;

export function characterizeIndex(sections: DraftSection[]): BookSection[] {
  const byId = new Map<string, BookSection>();
  return sections.map(section => {
    const prior = section as Partial<BookSection>;
    const match = articleLead.exec(section.label);
    const number = sectionLead.exec(section.label);
    const parent = section.parentId && byId.get(section.parentId);
    const inferred: EntryKind = match ? 'article' : number ? 'section'
      : section.label === 'Opening text' && section.position === 1 ? 'preamble'
      : /^(review notes|drafting (?:notes|sources))/i.test(section.label) || (parent && parent.entryKind === 'notes') ? 'notes' : 'unclassified';
    const entryKind = prior.entryKind ?? inferred;
    const [prefix, displayNumber] = match ? [match[0], match[1]] : number ? [number[0], number[0].trimEnd()] : ['', null];
    const result = { ...section, entryKind, title: prior.title === undefined ? section.label.slice(prefix.length) || null : prior.title,
      displayNumber: prior.displayNumber === undefined ? displayNumber : prior.displayNumber };
    byId.set(result.id, result);
    return result;
  });
}

export function withoutSectionNumber(markdown: string) {
  return markdown.replace(/^(#{1,6}\s+Article\s+)[IVXLCDM]+(?=[.·\s])/i, '$1')
    .replace(/^(\*\*)\d+(?:\.\d+)+\s+/u, '$1');
}

export function roman(number: number): string {
  const numerals = [[1000,'M'],[900,'CM'],[500,'D'],[400,'CD'],[100,'C'],[90,'XC'],[50,'L'],[40,'XL'],[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I']] as const;
  let result = '';
  for (const [value, label] of numerals) {
    while (number >= value) { result += label; number -= value; }
  }
  return result;
}
