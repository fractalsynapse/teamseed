import { participantOperation } from '../../runtime/src/operations.ts';
import { definePlugin, defineOperations } from '@fractalsynapse/treeseed/sdk';
import type { ReleaseService } from '@fractalsynapse/treeseed/publishing/release-service';
import { createPublicationPreview, getPublicationPreview, listPublications, publishEdition, withdrawEdition } from './publication-writes.ts';
import type { Principal } from '../../access/src/principal.ts';
import { inTransaction } from '@fractalsynapse/treeseed/postgres';

export default definePlugin({
  inject: ['teamseedPool','publishingReleaseService','publishingDataAccess'],
  operations: defineOperations<Principal>()(ctx => {
    const releases = ctx.get('publishingReleaseService') as ReleaseService;
    const pool = ctx.teamseedPool;
    return { ctx, releases, pool };
  }, {
      listPublications: ({ ctx, releases, pool }) => participantOperation(({ query }, actor) => listPublications(ctx.publishingDataAccess, pool, actor, query, releases)),
      createPublicationPreview: ({ ctx, releases, pool }) => participantOperation(({ body }, actor, key) => createPublicationPreview(ctx.publishingDataAccess, pool, actor, body as Parameters<typeof createPublicationPreview>[3], key, undefined, releases)),
      getPublicationPreview: ({ ctx, releases, pool }) => participantOperation(({ path }, actor) => inTransaction(pool, async (transaction) => {
          await transaction.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
          return getPublicationPreview(ctx.publishingDataAccess, transaction, actor, String(path.previewId), undefined, releases);
      })),
      publishEdition: ({ ctx, releases, pool }) => participantOperation(({ path, body }, actor, key) => publishEdition(ctx.publishingDataAccess, pool, actor, String(path.previewId), body as Parameters<typeof publishEdition>[4], key, undefined, releases)),
      withdrawEdition: ({ ctx, releases, pool }) => participantOperation(({ path, body }, actor, key) => withdrawEdition(ctx.publishingDataAccess, pool, actor, String(path.publicationId), body as Parameters<typeof withdrawEdition>[4], key, undefined, releases)),
    }),
});
