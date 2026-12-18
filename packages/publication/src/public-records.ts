import { keysetPage, matchesQuery } from '@fractalsynapse/treeseed/knowledge/query';
import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { livePublicEditions, resolvePublicEdition } from '@fractalsynapse/treeseed/publishing/reader';
import type { Pool } from 'pg';
import { unavailableRecord } from '../../runtime/src/problem.ts';

import { publicationSnapshot, type PublishedEntry, type PublicBook, type PublicEditionRef } from './editions.ts';
import { publicShelves } from './shelves.ts';

type Executor = Pick<Pool, 'query'>;

export async function readPublicSnapshot(publishing: Pick<PublishingDataAccess, 'reader'>, db: Executor, workspace: string, includeBodyForSlug?: string) {
  return publishing.reader.loadPublicationSnapshot<PublishedEntry, ReturnType<typeof publicationSnapshot>>(
    db, workspace, publicationSnapshot, includeBodyForSlug,
  );
}

export function readPublishedBody(publishing: Pick<PublishingDataAccess, 'reader'>, db: Executor, workspace: string, id: string) {
  return publishing.reader.readPublishedMarkdown(db, workspace, id);
}

export async function openPublicRecord(publishing: Pick<PublishingDataAccess, 'reader'>, db: Executor, workspace: string, slug: string, versionId?: string): Promise<PublicBook> {
  const snapshot = await readPublicSnapshot(publishing, db, workspace, slug);
  const resolved = resolvePublicEdition(snapshot, slug, versionId);
  if (!resolved) throw unavailableRecord();
  const { entry, bodyMarkdown, earlier } = resolved;
  const projection = snapshot.project(entry, Boolean(versionId));
  if (entry.edition.kind === 'document' && earlier && !projection.links.some(({ path }) => path === earlier.edition.editionPath)) {
    const { editionNumber, editionPath } = earlier.edition;
    projection.links.push({ path: editionPath,
      title: editionNumber === null ? 'Read an earlier edition' : `Read earlier edition ${editionNumber}` });
  }
  return { ...projection, bodyMarkdown, publishedAt: entry.publishedAt };
}

export type PublicLibraryCursor = Awaited<ReturnType<PublishingDataAccess['workspaces']['workspaceCursorSigner']>>;

export async function listPublicRecords(publishing: Pick<PublishingDataAccess, 'reader'>, db: Executor, workspace: string, query: Record<string, unknown>, signCursor: PublicLibraryCursor) {
  const { objectiveSlug, goalSlug, q, type, kind } = query;
  const snapshot = await readPublicSnapshot(publishing, db, workspace);
  const books = livePublicEditions(snapshot)
    .map((entry) => ({ ...snapshot.project(entry, false), publishedAt: entry.publishedAt }));
  const bySlug = new Map(books.map((book) => [book.slug, book]));
  if ((objectiveSlug && bySlug.get(String(objectiveSlug))?.documentType !== 'objective')
    || (goalSlug && bySlug.get(String(goalSlug))?.documentType !== 'goal')) throw unavailableRecord();

  function matchesObjective(book: (typeof books)[number]) {
    const parent: PublicEditionRef | null | undefined = book.ogsm?.parent;
    return !objectiveSlug || book.slug === objectiveSlug || parent?.slug === objectiveSlug
      || (parent?.documentType === 'goal' && bySlug.get(parent.slug)?.ogsm?.parent?.slug === objectiveSlug);
  }
  const publicBooks = books.filter((book) => (!type || type === book.documentType) && (!kind || kind === book.kind)
    && matchesObjective(book) && (!goalSlug || book.slug === goalSlug || book.ogsm?.parent?.slug === goalSlug)
    && matchesQuery(q ? String(q) : undefined, `${book.title} ${book.summary}`));

  const limit = Number(query.limit ?? 30);
  const cursor = signCursor<{ slug: string; shelf?: number }>(JSON.stringify(['public', workspace, objectiveSlug, goalSlug, q, type, kind, limit]));
  const after = typeof query.cursor === 'string' ? cursor.decode(query.cursor) : undefined;
  // Finish a traversal that began with a slug-only cursor in its original order.
  const legacyOrder = after !== undefined && after.shelf === undefined;
  const position = (book: (typeof publicBooks)[number]) => {
    const shelf = publicShelves.findIndex(({ types }) => types.some((value) => value === book.documentType));
    return { slug: book.slug, ...(!legacyOrder && { shelf: shelf === -1 ? publicShelves.length - 1 : shelf }) };
  };
  const compare = (left: ReturnType<typeof position>, right: ReturnType<typeof position>) =>
    (left.shelf ?? 0) - (right.shelf ?? 0) || left.slug.localeCompare(right.slug);
  const page = keysetPage(publicBooks, { position, compare, limit, after, encode: cursor.encode });
  const items = page.items.map(({ links: _links, bodyMarkdown: _text, successCriterion: _criterion, ogsm, ...card }) =>
    ({ ...card, ...(ogsm?.parent ? { ogsmParent: ogsm.parent } : {}) }));
  return { items, nextCursor: page.nextCursor };
}

export type PublicBooks = Awaited<ReturnType<typeof listPublicRecords>>;
export type { PublicBook } from './editions.ts';
