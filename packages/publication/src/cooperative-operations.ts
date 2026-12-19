import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type { RecordPublicationOperations } from '@fractalsynapse/treeseed/publishing/record-operations';
import type {} from '@fractalsynapse/treeseed/publishing/workflows';
import { cooperativePublication } from './cooperative-publication.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import type { Principal } from '../../access/src/principal.ts';

export default definePlugin({
  provides: ['recordPublicationPolicy'],
  inject: ['publishingDataAccess', 'publishingDatabase', 'publishingReleaseService', 'publishingWorkflows'],
  apply(ctx) {
    const publication = cooperativePublication(ctx.publishingDataAccess, ctx.publishingDatabase,
      ctx.publishingReleaseService, ctx.publishingWorkflows.recordPublication);
    const policy: RecordPublicationOperations<Principal> = {
      unavailable: unavailableRecord,
      history: publication.history,
      stage: (actor, input, key) => publication.stage(actor, input as Parameters<typeof publication.stage>[1], key),
      preview: publication.preview,
      publish: (actor, id, input, key) => publication.publish(actor, id, input as Parameters<typeof publication.publish>[2], key),
      withdraw: (actor, id, input, key) => publication.withdraw(actor, id, input as Parameters<typeof publication.withdraw>[2], key),
    };
    ctx.provide('recordPublicationPolicy', policy);
  },
});
