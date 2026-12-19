import { participantOperation } from '../../runtime/src/operations.ts';
import { definePlugin, defineOperations } from '@fractalsynapse/treeseed/sdk';
import type { Principal } from '../../access/src/principal.ts';
import { workHome } from './work-home.ts';

export default definePlugin({
  inject: ['publishingDatabase','publishingDataAccess'],
  operations: defineOperations<Principal>()(ctx => {
    const pool = ctx.publishingDatabase;
    return { ctx, pool };
  }, {
      getWorkHome: ({ ctx, pool }) => participantOperation((_input, principal) => workHome(ctx.publishingDataAccess, pool, principal)),
    }),
});
