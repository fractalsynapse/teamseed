import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type { Principal } from '../../access/src/principal.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { prepareWorkspaceSearch, type SearchQuery } from './search.ts';

export default definePlugin({
  provides: ['workspaceSearchPolicy'],
  inject: ['publishingDatabase', 'publishingDataAccess'],
  apply(ctx) {
    const { publishingDatabase, publishingDataAccess } = ctx;
    ctx.provide('workspaceSearchPolicy', {
      unavailable: unavailableRecord,
      prepare: (actor: Principal, query: SearchQuery) => prepareWorkspaceSearch(publishingDataAccess, publishingDatabase, actor, query),
    });
  },
});
