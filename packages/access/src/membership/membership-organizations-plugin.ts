import { membershipOperation } from './operation.ts';
import { definePlugin, defineOperations } from '@fractalsynapse/treeseed/sdk';
import type { Principal } from '../principal.ts';
import { createMembershipOrganization } from './managed-admission.ts';

export default definePlugin({
  inject: ['publishingDatabase','publishingDataAccess'],
  operations: defineOperations<Principal>()(ctx => {
    const pool = ctx.publishingDatabase;
    return { ctx, pool };
  }, {
      createMembershipOrganization: ({ ctx, pool }) => membershipOperation(({ body }, actor, _now, key) =>
          createMembershipOrganization(ctx.publishingDataAccess, pool, actor, body as Parameters<typeof createMembershipOrganization>[3], key)),
    }),
});
