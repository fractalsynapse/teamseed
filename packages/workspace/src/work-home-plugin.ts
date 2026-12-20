import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type { Principal } from '../../access/src/principal.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { workHome } from './work-home.ts';

export default definePlugin({
  provides: ['workspaceDashboardPolicy'],
  inject: ['publishingDatabase','publishingDataAccess'],
  apply(ctx) {
    ctx.provide('workspaceDashboardPolicy', {
      unavailable: unavailableRecord,
      read: (actor: Principal) => workHome(ctx.publishingDataAccess, ctx.publishingDatabase, actor),
    });
  },
});
