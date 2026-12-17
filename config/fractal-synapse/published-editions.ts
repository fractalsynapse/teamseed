import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { PoolClient } from 'pg';
import { readFileSync } from 'node:fs';
type SavedBook = { slug: string; versionId: string; title: string; summary: string; bodyMarkdown: string };
type SavedLibrary = { purpose: SavedBook; objectives: SavedBook[]; editionNumber: number; publishedAt: string };
import { fractalSynapseWorkspaceId } from './profile.ts';
import { publicEditionPaths, sourceTarget, type ProjectionInput } from '../../packages/publication/src/editions.ts';

function preservedBook(book: SavedBook, editionNumber: number, documentType: 'objective' | 'purpose'): ProjectionInput {
  const { slug, versionId, title, summary, bodyMarkdown } = book;
  return {
    targets: [], source: { kind: 'document', documentId: versionId, versionId },
    edition: { kind: 'document', slug, versionId, editionNumber, title, summary, documentType,
      ...publicEditionPaths(slug, versionId), bodyMarkdown },
  };
}

export async function preserveFractalSynapseEditions(publishing: Pick<PublishingDataAccess, 'importPublicRelease'>, db: PoolClient, workspaceId: string) {
  if (workspaceId !== fractalSynapseWorkspaceId) return;
  const preservedEditions = JSON.parse(readFileSync('/app/deployment/fractal-synapse/fixtures/fractal-synapse-public-editions.json', 'utf8')) as SavedLibrary;
  const purpose = preservedBook(preservedEditions.purpose, preservedEditions.editionNumber, 'purpose');
  const editions = [purpose, ...preservedEditions.objectives.map((item) => ({
    ...preservedBook(item, preservedEditions.editionNumber, 'objective'),
    parent: sourceTarget(purpose.source),
  }))];

  for (const record of editions) {
    const { slug, versionId } = record.edition;
    if (!versionId) throw new Error('A retained public record requires an exact edition.');
    await publishing.importPublicRelease(db, { workspace: workspaceId, id: versionId, slug, payload: record, publishedAt: preservedEditions.publishedAt });
  }
}
