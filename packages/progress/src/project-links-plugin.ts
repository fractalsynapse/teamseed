import type { OperationHandler } from '@fractalsynapse/treeseed/operations';
import { participantOperation } from '../../runtime/src/operations.ts';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type { Principal } from '../../access/src/principal.ts';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import { listProjectStrategies, saveStrategyProjectLink } from './projects.ts';

export default definePlugin({
  mount() {},
  operations(ctx): Record<string, OperationHandler<Principal>> {
    const pool = ctx.teamseedPool;
    const now = () => visualReferenceTime() ?? new Date();
    return {
      listProjectStrategies: participantOperation(({ path, query }, actor) => listProjectStrategies(ctx.publishingDataAccess, pool, actor, String(path.projectId), query, now())),
      saveStrategyProjectLink: participantOperation(({ path, body }, actor, key) =>
          saveStrategyProjectLink(ctx.publishingDataAccess, pool, actor, String(path.strategyId), String(path.projectId), body as Parameters<typeof saveStrategyProjectLink>[5], key, now())),
    };
  },
});
