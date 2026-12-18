import { keysetPage, matchesQuery, titlePositionOrder } from '@fractalsynapse/treeseed/knowledge/query';
import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Pool } from 'pg';
import type { Principal } from '../../access/src/principal.ts';
import { scopedCapability } from '../../access/src/authority.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { sitePath } from '../../ui/src/site/routes.ts';
import { readBooks, type Book, type BookSnapshot, type DocumentType, type Edition } from './books.ts';
import type { PagePosition } from './cursors.ts';
import { membershipPageErrors } from '../../access/src/membership/records.ts';
import { authoredParent, projectBook, projectEditionSummary } from './projection.ts';

export type BookQuery = { q?: string; types?: DocumentType[]; edition?: 'effective' | 'draft' | 'historical' | 'any';
  teamId?: string; objectiveId?: string; goalId?: string; cursor?: string; limit?: number };

function editionMatches(snapshot: BookSnapshot, book: Book, edition: Edition, query: BookQuery, current: boolean) {
  const { title, summary, bodyMarkdown } = edition.content;
  if (!matchesQuery(query.q, `${title}\n${summary}\n${bodyMarkdown}`, 'en')) return false;

  const pin = authoredParent(edition);
  const parent = pin ? snapshot.books.get(pin.id) : undefined;
  if (query.goalId) {
    const goal = book.document_type === 'goal' ? book.id : parent?.document_type === 'goal' ? parent.id : undefined;
    if (goal !== query.goalId) return false;
  }

  if (!query.objectiveId) return true;
  if (book.document_type === 'objective') return book.id === query.objectiveId;
  if (parent?.document_type === 'objective') return parent.id === query.objectiveId;
  if (parent?.document_type !== 'goal') return false;
  const goal = current ? snapshot.effective(parent.id) : pin?.versionId ? snapshot.exact(parent.id, pin.versionId) : undefined;
  return Boolean(goal && authoredParent(goal)?.id === query.objectiveId);
}

function* selectBooks(snapshot: BookSnapshot, principal: Principal, query: BookQuery, everyEdition = false) {
  for (const [type, id] of [['objective', query.objectiveId], ['goal', query.goalId]] as const) {
    if (id && snapshot.books.get(id)?.document_type !== type) throw unavailableRecord();
  }
  if (query.teamId && !principal.teamIds.includes(query.teamId)) throw unavailableRecord();

  const filter = query.edition ?? 'effective';
  const current = filter === 'effective';
  for (const book of snapshot.books.values()) {
    if (query.types && !query.types.includes(book.document_type)) continue;
    if (query.teamId && query.teamId !== book.team_id) continue;
    const effective = snapshot.effective(book.id);
    const matches = current ? (effective ? [effective] : []) : snapshot.history(book.id).filter((version) => {
      if (filter === 'draft') return !version.effectiveAt;
      if (filter === 'historical') return version.effectiveAt && version.effectiveAt <= snapshot.at && version.id !== effective?.id;
      return true;
    });
    for (const selected of matches) {
      if (!editionMatches(snapshot, book, selected, query, current)) continue;
      yield { book, selected };
      if (!everyEdition) break;
    }
  }
}

export async function pageResults<T extends PagePosition>(publishing: Pick<PublishingDataAccess, 'workspaces'>, pool: Pool, principal: Principal, query: BookQuery, books: T[], scopeName: string) {
  const limit = query.limit ?? 30;
  const scope = JSON.stringify([
    principal.id, principal.kind, principal.workspaceId, [...principal.teamIds].sort(), query.q ?? null, [...(query.types ?? [])].sort(),
    query.edition ?? 'effective', query.teamId ?? null, query.objectiveId ?? null, query.goalId ?? null, limit, scopeName, principal.grants ?? null,
  ]);
  const cursor = await publishing.workspaces.workspaceCursor<PagePosition>(pool, principal.workspaceId, scope,
    { ...membershipPageErrors, unavailable: () => new OperationProblem(503, 'unavailable', 'The library is unavailable.') });
  const after = query.cursor ? cursor.decode(query.cursor) : undefined;
  return keysetPage(books, { position: ({ id, title }) => ({ id, title }), compare: titlePositionOrder, limit, after, encode: cursor.encode });
}

export async function pageBooks(publishing: Pick<PublishingDataAccess, 'versions' | 'workspaces'>, pool: Pool, principal: Principal, query: BookQuery, now: Date) {
  const snapshot = await readBooks(publishing, pool, principal, now);
  const current = !query.edition || query.edition === 'effective';
  const books = Array.from(selectBooks(snapshot, principal, query), ({ book, selected }) => {
    const projection = projectBook(snapshot, book, selected, current ? 'current' : 'exact');
    const { number, status } = projectEditionSummary(snapshot, book, selected);
    return { ...projection, listedEdition: { versionId: selected.id, number, status },
      path: current ? projection.path : sitePath('document-version', { documentId: book.id, versionId: selected.id }) };
  });
  return { ...await pageResults(publishing, pool, principal, query, books, 'title-id'), total: books.length };
}

export function matchingBookHits(snapshot: BookSnapshot, principal: Principal, query: BookQuery) {
  const multiple = query.edition !== undefined && query.edition !== 'effective';
  return Array.from(selectBooks(snapshot, principal, query, multiple))
    .filter(({ book }) => scopedCapability(principal, 'knowledge:read', book.team_id))
    .map(({ book, selected }) => {
      const status = !selected.effectiveAt ? 'Draft' : selected.effectiveAt > snapshot.at ? 'Adopted'
        : snapshot.effective(book.id)?.id === selected.id ? 'In force' : 'Earlier edition';
      const type = book.document_type[0].toUpperCase() + book.document_type.slice(1);
      // A fixed-width descending version number gives identical titles a stable page position.
      const editionOrder = String(Number.MAX_SAFE_INTEGER - selected.number).padStart(16, '0');
      return {
        id: multiple ? `${book.id}:${editionOrder}:${selected.id}` : book.id,
        title: selected.content.title, target: { type: 'document' as const, id: book.id, versionId: selected.id },
        path: sitePath('document-version', { documentId: book.id, versionId: selected.id }), stateLabel: `${type} · v${selected.number} · ${status}`,
        documentType: book.document_type, editionNumber: selected.number,
        ...(selected.effectiveAt ? { effectiveAt: selected.effectiveAt.toISOString() } : {}),
      };
    });
}

export type LibraryPage = Awaited<ReturnType<typeof pageBooks>>;
