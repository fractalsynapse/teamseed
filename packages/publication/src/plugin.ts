import type { OperationHandler } from '@fractalsynapse/treeseed/operations';
import { participantOperation } from '../../runtime/src/operations.ts';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type { ReleaseService } from '@fractalsynapse/treeseed/publishing/release-service';
import { createPublicationPreview, getPublicationPreview, listPublications, publishEdition, withdrawEdition } from './publication-writes.ts';
import type { Principal } from '../../access/src/principal.ts';
import { inTransaction } from '@fractalsynapse/treeseed/postgres';

export default definePlugin({
  mount() {},
  operations(ctx): Record<string, OperationHandler<Principal>> {
    const releases = ctx.get('publishingReleaseService') as ReleaseService;
    const pool = ctx.teamseedPool;
    return {
      listPublications: participantOperation(({ query }, actor) => listPublications(ctx.publishingDataAccess, pool, actor, query, releases)),
      createPublicationPreview: participantOperation(({ body }, actor, key) => createPublicationPreview(ctx.publishingDataAccess, pool, actor, body as Parameters<typeof createPublicationPreview>[3], key, undefined, releases)),
      getPublicationPreview: participantOperation(({ path }, actor) => inTransaction(pool, async (transaction) => {
          await transaction.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
          return getPublicationPreview(ctx.publishingDataAccess, transaction, actor, String(path.previewId), undefined, releases);
      })),
      publishEdition: participantOperation(({ path, body }, actor, key) => publishEdition(ctx.publishingDataAccess, pool, actor, String(path.previewId), body as Parameters<typeof publishEdition>[4], key, undefined, releases)),
      withdrawEdition: participantOperation(({ path, body }, actor, key) => withdrawEdition(ctx.publishingDataAccess, pool, actor, String(path.publicationId), body as Parameters<typeof withdrawEdition>[4], key, undefined, releases)),
    };
  },
});
