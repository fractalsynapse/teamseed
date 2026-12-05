import type { Pool } from 'pg';
import type { Principal } from '../../access/src/principal.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { sitePath } from '../../contracts/src/site.ts';
import { readBooks, type Book, type BookSnapshot, type DocumentType, type Edition } from './books.ts';
import { listCursor, type PagePosition } from './cursors.ts';
import { authoredParent, projectBook } from './projection.ts';

type Query = { q?: string; types?: DocumentType[]; edition?: 'effective' | 'draft' | 'historical' | 'any';
  teamId?: string; objectiveId?: string; goalId?: string; cursor?: string; limit?: number };

const ordered = (left: PagePosition, right: PagePosition) => left.title.localeCompare(right.title, 'en') || left.id.localeCompare(right.id, 'en');

function editionMatches(snapshot: BookSnapshot, book: Book, edition: Edition, query: Query, current: boolean) {
  const search = query.q?.toLocaleLowerCase('en');
  const { title, summary, bodyMarkdown } = edition.content;
  if (search && !`${title}\n${summary}\n${bodyMarkdown}`.toLocaleLowerCase('en').includes(search)) return false;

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

function selectBooks(snapshot: BookSnapshot, principal: Principal, query: Query) {
  for (const [type, id] of [['objective', query.objectiveId], ['goal', query.goalId]] as const) {
    if (id && snapshot.books.get(id)?.document_type !== type) throw unavailableRecord();
  }
  if (query.teamId && !principal.teamIds.includes(query.teamId)) throw unavailableRecord();

  const filter = query.edition ?? 'effective';
  const current = filter === 'effective';
  const books = [];
  for (const book of snapshot.books.values()) {
    if (query.types && !query.types.includes(book.document_type)) continue;
    if (query.teamId && query.teamId !== book.team_id) continue;
    const effective = snapshot.effective(book.id);
    const matches = current ? (effective ? [effective] : []) : snapshot.history(book.id).filter((version) => {
      if (filter === 'draft') return !version.effectiveAt;
      if (filter === 'historical') return version.effectiveAt && version.effectiveAt <= snapshot.at && version.id !== effective?.id;
      return true;
    });
    const selected = matches.find((version) => editionMatches(snapshot, book, version, query, current));
    if (selected) books.push({ book, selected });
  }
  return books;
}

async function pageResults<T extends PagePosition>(pool: Pool, principal: Principal, query: Query, books: T[], scopeName: string) {
  const { rows: [workspace] } = await pool.query<{ signing_key: string }>('SELECT signing_key FROM library_cursor_keys WHERE workspace_id = $1', [principal.workspaceId]);
  if (!workspace) throw new OperationProblem(503, 'unavailable', 'The library is unavailable.');
  const limit = query.limit ?? 30;
  const scope = JSON.stringify([
    principal.id, principal.kind, principal.workspaceId, [...principal.teamIds].sort(), query.q ?? null, [...(query.types ?? [])].sort(),
    query.edition ?? 'effective', query.teamId ?? null, query.objectiveId ?? null, query.goalId ?? null, limit, scopeName, principal.grants ?? null,
  ]);
  const cursor = listCursor(workspace.signing_key, scope);
  const after = query.cursor ? cursor.decode(query.cursor) : undefined;
  const orderedBooks = books.sort(ordered).filter((item) => !after || ordered(item, after) > 0);
  const items = orderedBooks.slice(0, limit);
  const last = items.at(-1);
  return { items, nextCursor: last && orderedBooks.length > limit ? cursor.encode({ id: last.id, title: last.title }) : null };
}

export async function pageBooks(pool: Pool, principal: Principal, query: Query, now: Date) {
  const snapshot = await readBooks(pool, principal, now);
  const current = !query.edition || query.edition === 'effective';
  const books = selectBooks(snapshot, principal, query).map(({ book, selected }) => {
    const projection = projectBook(snapshot, book, selected, current ? 'current' : 'exact');
    return current ? projection : { ...projection, path: sitePath('document-version', { documentId: book.id, versionId: selected.id }) };
  });
  return pageResults(pool, principal, query, books, 'title-id');
}

export async function searchBooks(pool: Pool, principal: Principal, query: Query & { kind?: string }, now: Date) {
  const snapshot = await readBooks(pool, principal, now);
  const matches = !query.kind || query.kind === 'document' ? selectBooks(snapshot, principal, query) : [];
  const results = matches.map(({ book, selected }) => {
    const status = !selected.effectiveAt ? 'Draft' : selected.effectiveAt > now ? 'Adopted' : snapshot.effective(book.id)?.id === selected.id ? 'In force' : 'Earlier edition';
    return {
      id: book.id, title: selected.content.title, target: { type: 'document' as const, id: book.id, versionId: selected.id },
      path: sitePath('document-version', { documentId: book.id, versionId: selected.id }), stateLabel: `Version ${selected.number} · ${status}`,
    };
  });
  const page = await pageResults(pool, principal, query, results, `workspace-search:${query.kind ?? 'all'}`);
  return { items: page.items.map(({ title, target, path, stateLabel }) => ({ title, target, path, stateLabel })), nextCursor: page.nextCursor };
}

export type LibraryPage = Awaited<ReturnType<typeof pageBooks>>;
