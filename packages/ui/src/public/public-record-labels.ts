import type { DocumentType } from '../../../knowledge/src/books.ts';

export const publicTypes = {
  bylaw: 'Bylaws', purpose: 'Purpose', objective: 'Objective', goal: 'Goal', strategy: 'Strategy', policy: 'Policy', guide: 'Guide', report: 'Report',
} satisfies Record<DocumentType, string>;

export function publicTypeLabel(type: DocumentType | null) {
  return type ? publicTypes[type] : 'Decision';
}

export function publicEditionLabel(editionNumber: number | null) {
  return editionNumber === null ? null : `Edition ${editionNumber}`;
}
