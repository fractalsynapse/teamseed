import { workspacePublicPack } from '@fractalsynapse/treeseed/publishing/public-pack';
import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Pool, PoolClient } from 'pg';
import type { PublicWorkspaceProfile } from '../../runtime/src/installation.ts';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import type { PublicBook, PublishedEntry } from '../src/editions.ts';
import { readPublicSnapshot, readPublishedBody, recordPresentation } from '../src/public-records.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { publicShelves, type PublicShelf } from '../src/shelves.ts';

type ExportProfile = (client: PoolClient) => Promise<Pick<PublicWorkspaceProfile, 'name' | 'publicRecordOrigin'>>;

function cooperativePublicPack(publishing: Pick<PublishingDataAccess, 'reader'>, workspace: string) {
  return workspacePublicPack<PublishedEntry>({
    shelves: publicShelves,
    omitManifestFields: recordPresentation.omitManifestFields,
    referenceTime: visualReferenceTime,
    async load(client) {
      const snapshot = await readPublicSnapshot(publishing, client, workspace);
      return {
        ...snapshot,
        project(entry, exact) {
          const book = snapshot.project(entry, exact);
          return { ...book, references: recordPresentation.references(book), introMarkdown: recordPresentation.packIntro?.(book) };
        },
      };
    },
    read: (client, entry) => readPublishedBody(publishing, client, workspace, entry.id),
  });
}

export function previewPublicKnowledgeExport(publishing: Pick<PublishingDataAccess, 'reader'>, pool: Pool, workspace: string, shelves?: readonly PublicShelf[]) {
  return cooperativePublicPack(publishing, workspace).preview(pool, shelves);
}

export type PublicKnowledgeExportManifest = Awaited<ReturnType<typeof previewPublicKnowledgeExport>>;

export function downloadPublicKnowledgeExport(publishing: Pick<PublishingDataAccess, 'reader'>, pool: Pool, workspace: string, readProfile: ExportProfile, shelves?: readonly PublicShelf[]) {
  return cooperativePublicPack(publishing, workspace).download(pool, readProfile, shelves);
}

export async function openPublicRecord(publishing: Pick<PublishingDataAccess, 'reader'>, db: Pick<Pool, 'query'>, workspace: string, slug: string, versionId?: string): Promise<PublicBook> {
  const snapshot = await readPublicSnapshot(publishing, db, workspace, slug);
  return publishing.reader.projectPublicEdition<PublishedEntry, ReturnType<typeof snapshot.project>>(snapshot, slug, versionId,
    (entry, exact, earlier) => recordPresentation.exact(snapshot.project(entry, exact), entry, earlier), unavailableRecord);
}

export type PublicLibraryCursor = Awaited<ReturnType<PublishingDataAccess['workspaces']['workspaceCursorSigner']>>;

export async function listPublicRecords(publishing: Pick<PublishingDataAccess, 'reader'>, db: Pick<Pool, 'query'>, workspace: string, query: Record<string, unknown>, signCursor: PublicLibraryCursor) {
  const snapshot = await readPublicSnapshot(publishing, db, workspace);
  return publishing.reader.pagePublicSnapshot<PublishedEntry, ReturnType<typeof snapshot.project>, ReturnType<typeof recordPresentation.card>>(snapshot, workspace, query, {
    signCursor, facets: recordPresentation.facets(query), shelves: publicShelves,
    project: entry => snapshot.project(entry, false),
    includes: bySlug => recordPresentation.includes(query, bySlug),
    card: recordPresentation.card,
  });
}
