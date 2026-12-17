import { participantOperation } from '../../runtime/src/operations.ts';
import { definePlugin, defineOperations } from '@fractalsynapse/treeseed/sdk';
import type { Principal } from '../../access/src/principal.ts';
import { searchWorkspace, type SearchQuery } from './search.ts';

export default definePlugin({
  inject: ['teamseedPool','publishingDataAccess'],
  operations: defineOperations<Principal>()(ctx => {
    const pool = ctx.teamseedPool;
    return { ctx, pool };
  }, {
      search: ({ ctx, pool }) => participantOperation(({ query }, principal) => searchWorkspace(ctx.publishingDataAccess, pool, principal, query as SearchQuery)),
    }),
});
