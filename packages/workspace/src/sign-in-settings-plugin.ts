import type { OperationHandler } from '@fractalsynapse/treeseed/operations';
import { participantOperation } from '../../runtime/src/operations.ts';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type { Principal } from '../../access/src/principal.ts';
import { getSignInSettings, saveSignInSettings } from './sign-in-settings.ts';

export default definePlugin({
  mount() {},
  operations(ctx): Record<string, OperationHandler<Principal>> {
    const pool = ctx.teamseedPool;
    const config = ctx.teamseedConfig;
    return {
      getSignInSettings: participantOperation((_input, principal) => getSignInSettings(ctx.publishingDataAccess, pool, principal)),
      saveSignInSettings: participantOperation(({ body }, principal, key) =>
          saveSignInSettings(ctx.publishingDataAccess, pool, config, principal, body as Parameters<typeof saveSignInSettings>[4], key)),
    };
  },
});
