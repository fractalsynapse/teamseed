import { membershipOperation } from './operation.ts';
import { definePlugin, defineOperations } from '@fractalsynapse/treeseed/sdk';
import type { Principal } from '../principal.ts';
import { authorityDelegationOptions, createAuthorityGrant, listAuthorityGrants, listAuthorityParticipantOptions, revokeAuthorityGrant } from '../authority.ts';

export default definePlugin({
  inject: ['teamseedPool','publishingDataAccess'],
  operations: defineOperations<Principal>()(ctx => {
    const pool = ctx.teamseedPool;
    return { ctx, pool };
  }, {
      listAuthorityParticipantOptions: ({ ctx, pool }) => membershipOperation(({ query }, actor) => listAuthorityParticipantOptions(ctx.publishingDataAccess, pool, actor,
          query as Parameters<typeof listAuthorityParticipantOptions>[3])),
      listAuthorityGrants: ({ pool }) => membershipOperation(({ query }, actor) => listAuthorityGrants(pool, actor, query)),
      getAuthorityDelegationOptions: () => membershipOperation(({ query }, actor) => authorityDelegationOptions(actor, query.teamId as string | undefined ?? null)),
      createAuthorityGrant: ({ ctx, pool }) => membershipOperation(({ body }, actor, _now, key) => createAuthorityGrant(ctx.publishingDataAccess, pool, actor, body as Parameters<typeof createAuthorityGrant>[3], key)),
      revokeAuthorityGrant: ({ ctx, pool }) => membershipOperation(({ path, body }, actor, _now, key) => revokeAuthorityGrant(ctx.publishingDataAccess, pool, actor, String(path.grantId), body as Parameters<typeof revokeAuthorityGrant>[4], key)),
    }),
});
