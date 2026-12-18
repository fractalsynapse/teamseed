import { publicPackManifest, publicPackMarkdown, selectPublicPack } from '@fractalsynapse/treeseed/publishing/public-pack';
import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { livePublicEditions } from '@fractalsynapse/treeseed/publishing/reader';
import { streamMarkdown } from '@fractalsynapse/treeseed/publishing/export';
import type { Pool, PoolClient } from 'pg';
import type { PublicWorkspaceProfile } from '../../runtime/src/installation.ts';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import { type PublishedEntry } from './editions.ts';
import { readPublicSnapshot, readPublishedBody } from './public-records.ts';
import { publicShelves, type PublicShelf } from './shelves.ts';

type ExportProfile = (client: PoolClient) => Promise<Pick<PublicWorkspaceProfile, 'name' | 'publicRecordOrigin'>>;

async function readSelection(publishing: Pick<PublishingDataAccess, 'reader'>, client: PoolClient, workspace: string, shelves?: readonly PublicShelf[]) {
  const cutoff = visualReferenceTime()
    ?? (await client.query<{ cutoff: Date }>('SELECT statement_timestamp() AS cutoff')).rows[0].cutoff;
  const snapshot = await readPublicSnapshot(publishing, client, workspace);
  const entries = livePublicEditions(snapshot);
  const groups = selectPublicPack(entries, publicShelves, shelves);
  return { asOf: cutoff.toISOString(), snapshot, entries, groups };
}

function publicExportRead(publishing: Pick<PublishingDataAccess, 'exports' | 'reader'>, pool: Pool, workspace: string, shelves?: readonly PublicShelf[]) {
  return publishing.exports.readSnapshot(pool, client => readSelection(publishing, client, workspace, shelves));
}

export async function previewPublicKnowledgeExport(publishing: Pick<PublishingDataAccess, 'exports' | 'reader'>, pool: Pool, workspace: string, shelves?: readonly PublicShelf[]) {
  for await (const { selection: { asOf, groups } } of publicExportRead(publishing, pool, workspace, shelves)) {
    return publicPackManifest<PublishedEntry['edition'], PublishedEntry>(asOf, groups);
  }
  throw new Error('Public export selection is unavailable.');
}

export type PublicKnowledgeExportManifest = Awaited<ReturnType<typeof previewPublicKnowledgeExport>>;

async function* publicMarkdown(publishing: Pick<PublishingDataAccess, 'exports' | 'reader'>, pool: Pool, workspace: string, readProfile: ExportProfile, shelves?: readonly PublicShelf[]) {
  for await (const { client, selection: { asOf, snapshot, entries, groups } } of publicExportRead(publishing, pool, workspace, shelves)) {
    const { name, publicRecordOrigin } = await readProfile(client);
    yield* publicPackMarkdown({
      name, origin: publicRecordOrigin, asOf, entries, groups,
      project(entry) {
        const book = snapshot.project(entry, true);
        const references = [...book.links, ...(book.ogsm?.children ?? [])];
        if (book.ogsm?.parent) references.unshift(book.ogsm.parent);
        return { ...book, references };
      },
      read: entry => readPublishedBody(publishing, client, workspace, entry.id),
    });
  }
}

export async function downloadPublicKnowledgeExport(publishing: Pick<PublishingDataAccess, 'exports' | 'reader'>, pool: Pool, workspace: string, readProfile: ExportProfile, shelves?: readonly PublicShelf[]) {
  return streamMarkdown(publicMarkdown(publishing, pool, workspace, readProfile, shelves));
}
