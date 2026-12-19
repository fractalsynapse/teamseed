import { definePlugin, defineOperations } from '@fractalsynapse/treeseed/sdk';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import { getChamber, listChambers } from './chambers.ts';
import { participantOperation } from '../../runtime/src/operations.ts';

export default definePlugin({
  inject: ['publishingDatabase','publishingDataAccess'],
  operations: defineOperations<never>()(ctx => {
    const pool = ctx.publishingDatabase;
    return { ctx, pool };
  }, {
      listChambers: ({ pool }) => participantOperation(({ query }, actor) => listChambers(pool, actor, query)),
      getChamber: ({ ctx, pool }) => participantOperation(({ path }, actor) => getChamber(ctx.publishingDataAccess, pool, actor, String(path.chamberId), visualReferenceTime())),
    }),
});
