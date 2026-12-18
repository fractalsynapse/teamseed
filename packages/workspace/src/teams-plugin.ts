import { participantOperation } from '../../runtime/src/operations.ts';
import { definePlugin, defineOperations } from '@fractalsynapse/treeseed/sdk';
import type { Principal } from '../../access/src/principal.ts';
import { getTeam, pageTeams } from './teams.ts';

export default definePlugin({
  inject: ['teamseedPool','publishingDataAccess'],
  operations: defineOperations<Principal>()(ctx => {
    const pool = ctx.teamseedPool;
    return { ctx, pool };
  }, {
      listTeams: ({ ctx, pool }) => participantOperation(({ query }, principal) => pageTeams(ctx.publishingDataAccess, pool, principal, query)),
      getTeam: () => participantOperation(({ path }, principal) => getTeam(principal, String(path.teamId))),
    }),
});
