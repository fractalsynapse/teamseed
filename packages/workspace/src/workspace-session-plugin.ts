import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type { Principal } from '../../access/src/principal.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { workspaceSession } from './workspace-session.ts';

export default definePlugin({
  provides: ['workspaceSessionPolicy'],
  inject: ['teamseedPool', 'publishingDataAccess'],
  apply(ctx) {
    const { publishingDataAccess, teamseedPool } = ctx;
    ctx.provide('workspaceSessionPolicy', { unavailable: unavailableRecord,
      project: (actor: Principal) => workspaceSession(publishingDataAccess, teamseedPool, actor) });
  },
});
