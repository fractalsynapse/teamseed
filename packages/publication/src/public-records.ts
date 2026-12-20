import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { livePublicEditions, projectPublicEdition } from '@fractalsynapse/treeseed/publishing/reader';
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
  return projectPublicEdition(snapshot, slug, versionId, (entry, exact, earlier) => {
    const projection = snapshot.project(entry, exact);
    if (entry.edition.kind === 'document' && earlier && !projection.links.some(({ path }) => path === earlier.edition.editionPath)) {
      const { editionNumber, editionPath } = earlier.edition;
      projection.links.push({ path: editionPath,
        title: editionNumber === null ? 'Read an earlier edition' : `Read earlier edition ${editionNumber}` });
    }
    return projection;
  }, unavailableRecord);
}

export type PublicLibraryCursor = Awaited<ReturnType<PublishingDataAccess['workspaces']['workspaceCursorSigner']>>;

export async function listPublicRecords(publishing: Pick<PublishingDataAccess, 'reader'>, db: Executor, workspace: string, query: Record<string, unknown>, signCursor: PublicLibraryCursor) {
  const { objectiveSlug, goalSlug } = query;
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
  const page = publishing.reader.pagePublicEditions(books, workspace, query, {
    signCursor, facets: [objectiveSlug, goalSlug], shelves: publicShelves,
    includes: book => matchesObjective(book) && (!goalSlug || book.slug === goalSlug || book.ogsm?.parent?.slug === goalSlug),
  });
  const items = page.items.map(({ links: _links, bodyMarkdown: _text, successCriterion: _criterion, ogsm, ...card }) =>
    ({ ...card, ...(ogsm?.parent ? { ogsmParent: ogsm.parent } : {}) }));
  return { items, nextCursor: page.nextCursor };
}

export type PublicBooks = Awaited<ReturnType<typeof listPublicRecords>>;
export type { PublicBook } from './editions.ts';
