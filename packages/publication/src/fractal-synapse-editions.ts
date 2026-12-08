import type { PoolClient } from 'pg';
import preservedEditions from '../../../fixtures/fractal-synapse-public-editions.json' with { type: 'json' };
import { fractalSynapseWorkspaceId } from '../../runtime/src/installation.ts';
import { publicEditionPaths, sourceTarget, type ProjectionInput } from './editions.ts';

function preservedBook(book: typeof preservedEditions.purpose, documentType: 'objective' | 'purpose'): ProjectionInput {
  const { slug, versionId, title, summary, bodyMarkdown } = book;
  return {
    targets: [], source: { kind: 'document', documentId: versionId, versionId },
    edition: { kind: 'document', slug, versionId, editionNumber: preservedEditions.editionNumber, title, summary, documentType,
      ...publicEditionPaths(slug, versionId), bodyMarkdown },
  };
}

export async function preserveFractalSynapseEditions(db: PoolClient, workspaceId: string) {
  if (workspaceId !== fractalSynapseWorkspaceId) return;
  await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [JSON.stringify(['publication', workspaceId])]);
  const purpose = preservedBook(preservedEditions.purpose, 'purpose');
  const editions = [purpose, ...preservedEditions.objectives.map((item) => ({
    ...preservedBook(item, 'objective'),
    parent: sourceTarget(purpose.source),
  }))];

  for (const record of editions) {
    const { slug, versionId } = record.edition;
    const parameters = [workspaceId, versionId, slug, JSON.stringify(record), preservedEditions.publishedAt];
    const collision = await db.query(`SELECT 1 FROM publication_series WHERE workspace_id = $1 AND slug = $3
      UNION ALL SELECT 1 FROM publications WHERE workspace_id = $1 AND (id = $2 OR version_id = $2)`, parameters.slice(0, 3));
    if (collision.rowCount) throw new Error(`Cannot preserve the existing public edition at /record/${slug}: a publication already owns its identity.`);
    await db.query(`INSERT INTO imported_public_editions (workspace_id, id, slug, payload, published_at)
      VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`, parameters);
    const preserved = await db.query(`SELECT 1 FROM imported_public_editions WHERE workspace_id = $1
      AND id = $2 AND slug = $3 AND payload = $4::jsonb AND published_at = $5`, parameters);
    if (!preserved.rowCount) throw new Error(`The previously imported public edition at /record/${slug} differs.`);
  }
}
