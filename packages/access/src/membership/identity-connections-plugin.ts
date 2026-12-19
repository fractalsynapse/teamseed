import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type { IdentityConnectionOperations } from '@fractalsynapse/treeseed/identity/connection-operations';
import { unavailableRecord } from '../../../runtime/src/problem.ts';
import type { Principal } from '../principal.ts';
import { changeIdentityConnection, listIdentityConnections, listIdentityConnectionOptions } from '../identity-connections.ts';

export default definePlugin({
  provides: ['identityConnectionPolicy'],
  inject: ['publishingDatabase', 'teamseedConfig', 'publishingDataAccess'],
  apply(ctx) {
    const { publishingDatabase: pool, teamseedConfig: config, publishingDataAccess } = ctx;
    const policy: IdentityConnectionOperations<Principal> = {
      unavailable: unavailableRecord,
      list: (actor, query) => listIdentityConnections(pool, actor, query),
      options: (actor, id) => listIdentityConnectionOptions(pool, actor, id, config),
      change: (actor, id, change, key) => changeIdentityConnection(publishingDataAccess, pool, actor, id, change, key, config),
    };
    ctx.provide('identityConnectionPolicy', policy);
  },
});
