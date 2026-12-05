import type { DocumentType } from '../../knowledge/src/books.ts';

export const publicShelves = [
  { id: 'bylaws', title: 'Bylaws', exportLabel: 'Bylaws (whole book)', types: ['bylaw'] },
  { id: 'purpose_and_objectives', title: 'Purpose and objectives', exportLabel: 'Purpose and objectives', types: ['purpose', 'objective'] },
  { id: 'goals', title: 'Goals', exportLabel: 'Goals and success criteria', types: ['goal'] },
  { id: 'strategies', title: 'Strategies', exportLabel: 'Strategies and measures', types: ['strategy'] },
  { id: 'other_documents', title: 'Other governance records', exportLabel: 'Other published documents', types: ['policy', 'guide', 'report'] },
] as const satisfies readonly { id: string; title: string; exportLabel: string; types: readonly DocumentType[] }[];

export type PublicShelf = typeof publicShelves[number]['id'];
