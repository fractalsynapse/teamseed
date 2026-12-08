import type { Context } from 'cordis';
import { publicSite } from './corporate.ts';
import { listPublicRecords, openPublicRecord } from './public-records.ts';
import { downloadProspectus } from './prospectus.ts';
import { createPublicationPreview, getPublicationPreview, listPublications, publishEdition, withdrawEdition } from './publication-writes.ts';
import type { OperationInput } from '../../runtime/src/operations.ts';
import type { Principal } from '../../access/src/principal.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import type { LocalConfig } from '../../runtime/src/local-config.ts';
import { downloadPublicKnowledgeExport, previewPublicKnowledgeExport } from './public-export.ts';
import type { PublicShelf } from './shelves.ts';
import { inTransaction } from '../../runtime/src/postgres.ts';
import { readPublicProfile } from '../../runtime/src/installation.ts';

export const publicSitePlugin = {
  inject: ['teamseedOperations', 'teamseedPool', 'teamseedInstallation'],
  async apply(ctx: Context, config: LocalConfig) {
    const operations = ctx.teamseedOperations;
    const pool = ctx.teamseedPool;
    const { workspaceId, fractalSynapseCompatibility } = ctx.teamseedInstallation;
    const { rows: [workspace] } = await pool.query<{ signing_key: string }>('SELECT signing_key FROM library_cursor_keys WHERE workspace_id=$1', [workspaceId]);
    if (!workspace) throw new Error('Public library pagination is unavailable.');
    ctx.effect(() => operations.register('getPublicSite', () => {
      if (!fractalSynapseCompatibility) throw unavailableRecord();
      return publicSite();
    }));
    ctx.effect(() => operations.register('downloadInvestorProspectus', () => {
      if (!fractalSynapseCompatibility) throw unavailableRecord();
      return downloadProspectus();
    }));
    ctx.effect(() => operations.register('listPublicRecords', ({ query }) => listPublicRecords(pool, workspaceId, query, workspace.signing_key)));
    ctx.effect(() => operations.register('previewPublicKnowledgeExport', ({ query }) =>
      previewPublicKnowledgeExport(pool, workspaceId, query.shelves as PublicShelf[] | undefined)));
    ctx.effect(() => operations.register('downloadPublicKnowledgeExport', ({ query }) =>
      downloadPublicKnowledgeExport(pool, workspaceId, (transaction) => readPublicProfile(transaction, config), query.shelves as PublicShelf[] | undefined)));
    ctx.effect(() => operations.register('getPublicRecord', ({ path, query }) => openPublicRecord(pool, workspaceId, String(path.slug), typeof query.versionId === 'string' ? query.versionId : undefined)));
    function operator(id: string, handler: (input: OperationInput, actor: Principal, key: string) => unknown) {
      ctx.effect(() => operations.register(id, (input, principal) => {
        if (!principal) throw unavailableRecord();
        return handler(input, principal, String(input.header['Idempotency-Key'] ?? ''));
      }));
    }
    operator('listPublications', ({ query }, actor) => listPublications(pool, actor, query));
    operator('createPublicationPreview', ({ body }, actor, key) => createPublicationPreview(pool, actor, body as Parameters<typeof createPublicationPreview>[2], key));
    operator('getPublicationPreview', ({ path }, actor) => inTransaction(pool, async (transaction) => {
      await transaction.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
      return getPublicationPreview(transaction, actor, String(path.previewId));
    }));
    operator('publishEdition', ({ path, body }, actor, key) => publishEdition(pool, actor, String(path.previewId), body as Parameters<typeof publishEdition>[3], key));
    operator('withdrawEdition', ({ path, body }, actor, key) => withdrawEdition(pool, actor, String(path.publicationId), body as Parameters<typeof withdrawEdition>[3], key));
  },
};
