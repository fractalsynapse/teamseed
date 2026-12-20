import type { BookEdition, projectEditionSummary } from './projection.ts';

export { effectiveEditionSuccessors } from '@fractalsynapse/treeseed/edition-history';

export type EditionHistoryPage = { items: ReturnType<typeof projectEditionSummary>[]; nextCursor: string | null };
export type EditionComparison = { baseVersion: BookEdition | null; candidateVersion: BookEdition };
