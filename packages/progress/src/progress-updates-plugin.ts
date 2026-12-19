import { participantOperation } from '../../runtime/src/operations.ts';
import { definePlugin, defineOperations } from '@fractalsynapse/treeseed/sdk';
import type { Principal } from '../../access/src/principal.ts';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import { getProgressUpdate, listProgressUpdates, recordProgressUpdate } from './updates.ts';

export default definePlugin({
  inject: ['publishingDatabase','publishingDataAccess'],
  operations: defineOperations<Principal>()(ctx => {
    const pool = ctx.publishingDatabase;
    const now = () => visualReferenceTime() ?? new Date();
    return { ctx, pool, now };
  }, {
      listProgressUpdates: ({ ctx, pool, now }) => participantOperation(({ query }, actor) => listProgressUpdates(ctx.publishingDataAccess, pool, actor, query, now())),
      getProgressUpdate: ({ ctx, pool, now }) => participantOperation(({ path }, actor) => getProgressUpdate(ctx.publishingDataAccess, pool, actor, String(path.documentId), String(path.updateId), now())),
      recordProgressUpdate: ({ ctx, pool, now }) => participantOperation(({ body, path }, actor, key, channel) =>
          recordProgressUpdate(ctx.publishingDataAccess, pool, actor, String(path.documentId), body as Parameters<typeof recordProgressUpdate>[4], key,
            now(), channel)),
    }),
});
