import { participantOperation } from '../../runtime/src/operations.ts';
import { definePlugin, defineOperations } from '@fractalsynapse/treeseed/sdk';
import type { Principal } from '../../access/src/principal.ts';
import { workspaceSession } from './workspace-session.ts';

export default definePlugin({
  inject: ['teamseedPool','publishingDataAccess'],
  operations: defineOperations<Principal>()(ctx => {
    const pool = ctx.teamseedPool;
    return { ctx, pool };
  }, {
      getSession: ({ ctx, pool }) => participantOperation((_input, principal) => workspaceSession(ctx.publishingDataAccess, pool, principal)),
    }),
});
