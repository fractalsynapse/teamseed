import type { OperationHandler } from '@fractalsynapse/treeseed/operations';
import { membershipOperation } from './operation.ts';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type { Principal } from '../principal.ts';
import { createMembershipOrganization } from './managed-admission.ts';

export default definePlugin({
  mount() {},
  operations(ctx): Record<string, OperationHandler<Principal>> {
    const pool = ctx.teamseedPool;
    return {
      createMembershipOrganization: membershipOperation(({ body }, actor, _now, key) =>
          createMembershipOrganization(ctx.publishingDataAccess, pool, actor, body as Parameters<typeof createMembershipOrganization>[3], key)),
    };
  },
});
