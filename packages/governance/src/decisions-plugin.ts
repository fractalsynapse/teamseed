import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import { getDecision, listDecisionDocumentOptions, listDecisions } from './decision-records.ts';
import { participantOperation } from '../../runtime/src/operations.ts';

export default definePlugin({
  mount() {},
  operations(ctx) {
    const pool = ctx.teamseedPool;
    return {
      listDecisionDocumentOptions: participantOperation(({ query }, actor) => listDecisionDocumentOptions(ctx.publishingDataAccess, pool, actor, query)),
      listDecisions: participantOperation(({ query }, actor) => listDecisions(ctx.publishingDataAccess, pool, actor, query)),
      getDecision: participantOperation(({ path }, actor) => getDecision(ctx.publishingDataAccess, pool, actor, String(path.decisionId))),
    };
  },
});
