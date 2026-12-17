import type { OperationHandler } from '@fractalsynapse/treeseed/operations';
import { participantOperation } from '../../runtime/src/operations.ts';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type { Principal } from '../../access/src/principal.ts';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import { createMeasure, getMeasure, listMeasureStrategyOptions, listMeasures } from './measures.ts';

export default definePlugin({
  mount() {},
  operations(ctx): Record<string, OperationHandler<Principal>> {
    const pool = ctx.teamseedPool;
    const now = () => visualReferenceTime() ?? new Date();
    return {
      listMeasureStrategyOptions: participantOperation(({ query }, actor) => listMeasureStrategyOptions(ctx.publishingDataAccess, pool, actor, query)),
      listMeasures: participantOperation(({ query }, actor) => listMeasures(ctx.publishingDataAccess, pool, actor, query, now())),
      getStrategyProgress: participantOperation(({ query, path }, actor) => listMeasures(ctx.publishingDataAccess, pool, actor, { ...query, strategyId: String(path.strategyId) }, now())),
      getMeasure: participantOperation(({ path }, actor) => getMeasure(ctx.publishingDataAccess, pool, actor, String(path.measureId), now())),
      createMeasure: participantOperation(({ body, path }, actor, key, channel) =>
          createMeasure(ctx.publishingDataAccess, pool, actor, String(path.strategyId), body as Parameters<typeof createMeasure>[4], key, new Date(), channel)),
    };
  },
});
