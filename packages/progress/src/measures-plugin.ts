import { participantOperation } from '../../runtime/src/operations.ts';
import { definePlugin, defineOperations } from '@fractalsynapse/treeseed/sdk';
import type { Principal } from '../../access/src/principal.ts';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import { createMeasure, getMeasure, listMeasureStrategyOptions, listMeasures } from './measures.ts';

export default definePlugin({
  inject: ['publishingDatabase','publishingDataAccess'],
  operations: defineOperations<Principal>()(ctx => {
    const pool = ctx.publishingDatabase;
    const now = () => visualReferenceTime() ?? new Date();
    return { ctx, pool, now };
  }, {
      listMeasureStrategyOptions: ({ ctx, pool }) => participantOperation(({ query }, actor) => listMeasureStrategyOptions(ctx.publishingDataAccess, pool, actor, query)),
      listMeasures: ({ ctx, pool, now }) => participantOperation(({ query }, actor) => listMeasures(ctx.publishingDataAccess, pool, actor, query, now())),
      getStrategyProgress: ({ ctx, pool, now }) => participantOperation(({ query, path }, actor) => listMeasures(ctx.publishingDataAccess, pool, actor, { ...query, strategyId: String(path.strategyId) }, now())),
      getMeasure: ({ ctx, pool, now }) => participantOperation(({ path }, actor) => getMeasure(ctx.publishingDataAccess, pool, actor, String(path.measureId), now())),
      createMeasure: ({ ctx, pool }) => participantOperation(({ body, path }, actor, key, channel) =>
          createMeasure(ctx.publishingDataAccess, pool, actor, String(path.strategyId), body as Parameters<typeof createMeasure>[4], key, new Date(), channel)),
    }),
});
