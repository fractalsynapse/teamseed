import { participantOperation } from '../../runtime/src/operations.ts';
import { defineOperations } from '@fractalsynapse/treeseed/sdk';
import { cooperativePublication } from './cooperative-publication.ts';
import type {} from '@fractalsynapse/treeseed/publishing/workflows';
import type { Principal } from '../../access/src/principal.ts';
import { inTransaction } from '@fractalsynapse/treeseed/postgres';

export const cooperativePublicationOperations = defineOperations<Principal>()(ctx => ({
  pool: ctx.teamseedPool,
  publication: cooperativePublication(ctx.publishingDataAccess, ctx.teamseedPool, ctx.publishingReleaseService, ctx.publishingWorkflows.recordPublication),
}), {
  listPublications: ({ publication }) => participantOperation(({ query }, actor) => publication.history(actor, query)),
  createPublicationPreview: ({ publication }) => participantOperation(({ body }, actor, key) =>
    publication.stage(actor, body as Parameters<typeof publication.stage>[1], key)),
  getPublicationPreview: ({ pool, publication }) => participantOperation(({ path }, actor) => inTransaction(pool, async transaction => {
    await transaction.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    return publication.preview(transaction, actor, String(path.previewId));
  })),
  publishEdition: ({ publication }) => participantOperation(({ path, body }, actor, key) =>
    publication.publish(actor, String(path.previewId), body as Parameters<typeof publication.publish>[2], key)),
  withdrawEdition: ({ publication }) => participantOperation(({ path, body }, actor, key) =>
    publication.withdraw(actor, String(path.publicationId), body as Parameters<typeof publication.withdraw>[2], key)),
});
