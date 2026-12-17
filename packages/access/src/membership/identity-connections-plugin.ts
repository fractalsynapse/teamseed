import type { OperationHandler } from '@fractalsynapse/treeseed/operations';
import { membershipOperation } from './operation.ts';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type { OperationInput } from '../../../runtime/src/operations.ts';
import type { Principal } from '../principal.ts';
import { changeIdentityConnection, listIdentityConnections, listIdentityConnectionOptions } from '../identity-connections.ts';

export default definePlugin({
  mount() {},
  operations(ctx): Record<string, OperationHandler<Principal>> {
    const pool = ctx.teamseedPool;
    const config = ctx.teamseedConfig;
    function identityChange(operation: 'saveIdentityConnection' | 'verifyIdentityConnection' | 'disableIdentityConnection') {
      return ({ path, body }: OperationInput, actor: Principal, _now: Date, key: string) => changeIdentityConnection(ctx.publishingDataAccess, pool, actor,
        String(path.connectionId), { operation, settings: body } as Parameters<typeof changeIdentityConnection>[4], key, config);
    }
    return {
      listIdentityConnections: membershipOperation(({ query }, actor) => listIdentityConnections(pool, actor, query)),
      listIdentityConnectionOptions: membershipOperation(({ path }, actor) => listIdentityConnectionOptions(pool, actor, String(path.connectionId), config)),
      saveIdentityConnection: membershipOperation(identityChange('saveIdentityConnection')),
      verifyIdentityConnection: membershipOperation(identityChange('verifyIdentityConnection')),
      disableIdentityConnection: membershipOperation(identityChange('disableIdentityConnection')),
    };
  },
});
