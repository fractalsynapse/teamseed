import { definePlugin, defineOperations } from '@fractalsynapse/treeseed/sdk';
import { getDecision, listDecisionDocumentOptions, listDecisions } from './decision-records.ts';
import { participantOperation } from '../../runtime/src/operations.ts';

export default definePlugin({
  inject: ['publishingDatabase','publishingDataAccess'],
  operations: defineOperations<never>()(ctx => {
    const pool = ctx.publishingDatabase;
    return { ctx, pool };
  }, {
      listDecisionDocumentOptions: ({ ctx, pool }) => participantOperation(({ query }, actor) => listDecisionDocumentOptions(ctx.publishingDataAccess, pool, actor, query)),
      listDecisions: ({ ctx, pool }) => participantOperation(({ query }, actor) => listDecisions(ctx.publishingDataAccess, pool, actor, query)),
      getDecision: ({ ctx, pool }) => participantOperation(({ path }, actor) => getDecision(ctx.publishingDataAccess, pool, actor, String(path.decisionId))),
    }),
});
