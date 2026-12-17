import { membershipOperation } from './operation.ts';
import { definePlugin, defineOperations } from '@fractalsynapse/treeseed/sdk';
import type { OperationInput } from '../../../runtime/src/operations.ts';
import type { Principal } from '../principal.ts';
import { changeIdentityConnection, listIdentityConnections, listIdentityConnectionOptions } from '../identity-connections.ts';

export default definePlugin({
  inject: ['teamseedPool','teamseedConfig','publishingDataAccess'],
  operations: defineOperations<Principal>()(ctx => {
    const pool = ctx.teamseedPool;
    const config = ctx.teamseedConfig;
    function identityChange(operation: 'saveIdentityConnection' | 'verifyIdentityConnection' | 'disableIdentityConnection') {
      return ({ path, body }: OperationInput, actor: Principal, _now: Date, key: string) => changeIdentityConnection(ctx.publishingDataAccess, pool, actor,
        String(path.connectionId), { operation, settings: body } as Parameters<typeof changeIdentityConnection>[4], key, config);
    }
    return { ctx, pool, config, identityChange };
  }, {
      listIdentityConnections: ({ pool }) => membershipOperation(({ query }, actor) => listIdentityConnections(pool, actor, query)),
      listIdentityConnectionOptions: ({ pool, config }) => membershipOperation(({ path }, actor) => listIdentityConnectionOptions(pool, actor, String(path.connectionId), config)),
      saveIdentityConnection: ({ identityChange }) => membershipOperation(identityChange('saveIdentityConnection')),
      verifyIdentityConnection: ({ identityChange }) => membershipOperation(identityChange('verifyIdentityConnection')),
      disableIdentityConnection: ({ identityChange }) => membershipOperation(identityChange('disableIdentityConnection')),
    }),
});
