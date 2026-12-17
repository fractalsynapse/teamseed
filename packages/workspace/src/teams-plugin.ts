import type { OperationHandler } from '@fractalsynapse/treeseed/operations';
import { participantOperation } from '../../runtime/src/operations.ts';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type { Principal } from '../../access/src/principal.ts';
import { getTeam, pageTeams } from './teams.ts';

export default definePlugin({
  mount() {},
  operations(ctx): Record<string, OperationHandler<Principal>> {
    const pool = ctx.teamseedPool;
    return {
      listTeams: participantOperation(({ query }, principal) => pageTeams(pool, principal, query)),
      getTeam: participantOperation(({ path }, principal) => getTeam(principal, String(path.teamId))),
    };
  },
});
