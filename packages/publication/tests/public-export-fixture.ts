import { workspacePublicPack } from '@fractalsynapse/treeseed/publishing/public-pack';
import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Pool, PoolClient } from 'pg';
import type { PublicWorkspaceProfile } from '../../runtime/src/installation.ts';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import type { PublishedEntry } from '../src/editions.ts';
import { readPublicSnapshot, readPublishedBody, recordPresentation } from '../src/public-records.ts';
import { publicShelves, type PublicShelf } from '../src/shelves.ts';

type ExportProfile = (client: PoolClient) => Promise<Pick<PublicWorkspaceProfile, 'name' | 'publicRecordOrigin'>>;

function cooperativePublicPack(publishing: Pick<PublishingDataAccess, 'reader'>, workspace: string) {
  return workspacePublicPack<PublishedEntry>({
    shelves: publicShelves,
    referenceTime: visualReferenceTime,
    async load(client) {
      const snapshot = await readPublicSnapshot(publishing, client, workspace);
      return {
        ...snapshot,
        project(entry, exact) {
          const book = snapshot.project(entry, exact);
          return { ...book, references: recordPresentation.references(book) };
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
