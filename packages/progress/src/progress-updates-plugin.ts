import type { OperationHandler } from '@fractalsynapse/treeseed/operations';
import { participantOperation } from '../../runtime/src/operations.ts';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type { Principal } from '../../access/src/principal.ts';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import { getProgressUpdate, listProgressUpdates, recordProgressUpdate } from './updates.ts';

export default definePlugin({
  mount() {},
  operations(ctx): Record<string, OperationHandler<Principal>> {
    const pool = ctx.teamseedPool;
    const now = () => visualReferenceTime() ?? new Date();
    return {
      listProgressUpdates: participantOperation(({ query }, actor) => listProgressUpdates(ctx.publishingDataAccess, pool, actor, query, now())),
      getProgressUpdate: participantOperation(({ path }, actor) => getProgressUpdate(ctx.publishingDataAccess, pool, actor, String(path.documentId), String(path.updateId), now())),
      recordProgressUpdate: participantOperation(({ body, path }, actor, key, channel) =>
          recordProgressUpdate(ctx.publishingDataAccess, pool, actor, String(path.documentId), body as Parameters<typeof recordProgressUpdate>[4], key,
            now(), channel)),
    };
  },
});
