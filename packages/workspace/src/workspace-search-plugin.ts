import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type { Principal } from '../../access/src/principal.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { searchWorkspace, type SearchQuery } from './search.ts';

export default definePlugin({
  provides: ['workspaceSearchPolicy'],
  inject: ['teamseedPool', 'publishingDataAccess'],
  apply(ctx) {
    const { teamseedPool, publishingDataAccess } = ctx;
    ctx.provide('workspaceSearchPolicy', {
      unavailable: unavailableRecord,
      search: (actor: Principal, query: SearchQuery) => searchWorkspace(publishingDataAccess, teamseedPool, actor, query),
    });
  },
});
