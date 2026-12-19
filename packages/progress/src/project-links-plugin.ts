import { participantOperation } from '../../runtime/src/operations.ts';
import { definePlugin, defineOperations } from '@fractalsynapse/treeseed/sdk';
import type { Principal } from '../../access/src/principal.ts';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import { listProjectStrategies, saveStrategyProjectLink } from './projects.ts';

export default definePlugin({
  inject: ['publishingDatabase','publishingDataAccess'],
  operations: defineOperations<Principal>()(ctx => {
    const pool = ctx.publishingDatabase;
    const now = () => visualReferenceTime() ?? new Date();
    return { ctx, pool, now };
  }, {
      listProjectStrategies: ({ ctx, pool, now }) => participantOperation(({ path, query }, actor) => listProjectStrategies(ctx.publishingDataAccess, pool, actor, String(path.projectId), query, now())),
      saveStrategyProjectLink: ({ ctx, pool, now }) => participantOperation(({ path, body }, actor, key) =>
          saveStrategyProjectLink(ctx.publishingDataAccess, pool, actor, String(path.strategyId), String(path.projectId), body as Parameters<typeof saveStrategyProjectLink>[5], key, now())),
    }),
});
