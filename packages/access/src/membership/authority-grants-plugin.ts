import type { OperationHandler } from '@fractalsynapse/treeseed/operations';
import { membershipOperation } from './operation.ts';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type { Principal } from '../principal.ts';
import { authorityDelegationOptions, createAuthorityGrant, listAuthorityGrants, listAuthorityParticipantOptions, revokeAuthorityGrant } from '../authority.ts';

export default definePlugin({
  mount() {},
  operations(ctx): Record<string, OperationHandler<Principal>> {
    const pool = ctx.teamseedPool;
    return {
      listAuthorityParticipantOptions: membershipOperation(({ query }, actor) => listAuthorityParticipantOptions(pool, actor,
          query as Parameters<typeof listAuthorityParticipantOptions>[2])),
      listAuthorityGrants: membershipOperation(({ query }, actor) => listAuthorityGrants(pool, actor, query)),
      getAuthorityDelegationOptions: membershipOperation(({ query }, actor) => authorityDelegationOptions(actor, query.teamId as string | undefined ?? null)),
      createAuthorityGrant: membershipOperation(({ body }, actor, _now, key) => createAuthorityGrant(ctx.publishingDataAccess, pool, actor, body as Parameters<typeof createAuthorityGrant>[3], key)),
      revokeAuthorityGrant: membershipOperation(({ path, body }, actor, _now, key) => revokeAuthorityGrant(ctx.publishingDataAccess, pool, actor, String(path.grantId), body as Parameters<typeof revokeAuthorityGrant>[4], key)),
    };
  },
});
