import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Pool } from 'pg';
import { unavailableRecord } from '../../runtime/src/problem.ts';

import { publicationSnapshot, type PublishedEntry, type PublicBook, type PublicEditionRef } from './editions.ts';
import { publicShelves } from './shelves.ts';
import type { PublicRecordPolicy } from '@fractalsynapse/treeseed/publishing/public-record-operations';

type Executor = Pick<Pool, 'query'>;

export async function readPublicSnapshot(publishing: Pick<PublishingDataAccess, 'reader'>, db: Executor, workspace: string, includeBodyForSlug?: string) {
  return publishing.reader.loadPublicationSnapshot<PublishedEntry, ReturnType<typeof publicationSnapshot>>(
    db, workspace, publicationSnapshot, includeBodyForSlug,
  );
}

export function readPublishedBody(publishing: Pick<PublishingDataAccess, 'reader'>, db: Executor, workspace: string, id: string) {
  return publishing.reader.readPublishedMarkdown(db, workspace, id);
}

type PublicView = ReturnType<ReturnType<typeof publicationSnapshot>['project']>;

export const recordPresentation: Pick<PublicRecordPolicy<PublishedEntry, PublicView>, 'facets' | 'includes' | 'card' | 'exact' | 'references'> = {
  facets: ({ objectiveSlug, goalSlug }) => [objectiveSlug, goalSlug],
  includes({ objectiveSlug, goalSlug }, bySlug) {
    if ((objectiveSlug && bySlug.get(String(objectiveSlug))?.documentType !== 'objective')
      || (goalSlug && bySlug.get(String(goalSlug))?.documentType !== 'goal')) throw unavailableRecord();
    return book => {
      const parent: PublicEditionRef | null | undefined = book.ogsm?.parent;
      const matchesObjective = !objectiveSlug || book.slug === objectiveSlug || parent?.slug === objectiveSlug
        || (parent?.documentType === 'goal' && bySlug.get(parent.slug)?.ogsm?.parent?.slug === objectiveSlug);
      return matchesObjective && (!goalSlug || book.slug === goalSlug || parent?.slug === goalSlug);
    };
  },
  card: projectCard,
  exact(projection, entry, earlier) {
    if (entry.edition.kind === 'document' && earlier && !projection.links.some(({ path }) => path === earlier.edition.editionPath)) {
      const { editionNumber, editionPath } = earlier.edition;
      projection.links.push({ path: editionPath,
        title: editionNumber === null ? 'Read an earlier edition' : `Read earlier edition ${editionNumber}` });
    }
    return projection;
  },
  references(book) {
    const references = [...book.links, ...(book.ogsm?.children ?? [])];
    if (book.ogsm?.parent) references.unshift(book.ogsm.parent);
    return references;
  },
};

function projectCard({ links: _links, bodyMarkdown: _text, successCriterion: _criterion, ogsm, ...card }: PublicView & { bodyMarkdown?: string; publishedAt: string }) {
  return { ...card, ...(ogsm?.parent ? { ogsmParent: ogsm.parent } : {}) };
}

export async function openPublicRecord(publishing: Pick<PublishingDataAccess, 'reader'>, db: Executor, workspace: string, slug: string, versionId?: string): Promise<PublicBook> {
  const snapshot = await readPublicSnapshot(publishing, db, workspace, slug);
  return publishing.reader.projectPublicEdition<PublishedEntry, PublicView>(snapshot, slug, versionId,
    (entry, exact, earlier) => recordPresentation.exact(snapshot.project(entry, exact), entry, earlier), unavailableRecord);
}

export type PublicLibraryCursor = Awaited<ReturnType<PublishingDataAccess['workspaces']['workspaceCursorSigner']>>;

export async function listPublicRecords(publishing: Pick<PublishingDataAccess, 'reader'>, db: Executor, workspace: string, query: Record<string, unknown>, signCursor: PublicLibraryCursor) {
  const snapshot = await readPublicSnapshot(publishing, db, workspace);
  return publishing.reader.pagePublicSnapshot<PublishedEntry, PublicView, ReturnType<typeof projectCard>>(snapshot, workspace, query, {
    signCursor, facets: recordPresentation.facets(query), shelves: publicShelves,
    project: entry => snapshot.project(entry, false),
    includes: bySlug => recordPresentation.includes(query, bySlug),
    card: projectCard,
  });
}

export type PublicBooks = Awaited<ReturnType<typeof listPublicRecords>>;
export type { PublicBook } from './editions.ts';
