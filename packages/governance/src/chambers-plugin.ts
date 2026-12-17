import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import { getChamber, listChambers } from './chambers.ts';
import { participantOperation } from '../../runtime/src/operations.ts';

export default definePlugin({
  mount() {},
  operations(ctx) {
    const pool = ctx.teamseedPool;
    return {
      listChambers: participantOperation(({ query }, actor) => listChambers(pool, actor, query)),
      getChamber: participantOperation(({ path }, actor) => getChamber(ctx.publishingDataAccess, pool, actor, String(path.chamberId), visualReferenceTime())),
    };
  },
});
