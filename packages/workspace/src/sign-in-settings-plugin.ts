import { participantOperation } from '../../runtime/src/operations.ts';
import { definePlugin, defineOperations } from '@fractalsynapse/treeseed/sdk';
import type { Principal } from '../../access/src/principal.ts';
import { getSignInSettings, saveSignInSettings } from './sign-in-settings.ts';

export default definePlugin({
  inject: ['teamseedPool','teamseedConfig','publishingDataAccess'],
  operations: defineOperations<Principal>()(ctx => {
    const pool = ctx.teamseedPool;
    const config = ctx.teamseedConfig;
    return { ctx, pool, config };
  }, {
      getSignInSettings: ({ ctx, pool }) => participantOperation((_input, principal) => getSignInSettings(ctx.publishingDataAccess, pool, principal)),
      saveSignInSettings: ({ ctx, pool, config }) => participantOperation(({ body }, principal, key) =>
          saveSignInSettings(ctx.publishingDataAccess, pool, config, principal, body as Parameters<typeof saveSignInSettings>[4], key)),
    }),
});
