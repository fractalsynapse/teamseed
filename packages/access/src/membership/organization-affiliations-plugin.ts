import { membershipOperation } from './operation.ts';
import { definePlugin, defineOperations } from '@fractalsynapse/treeseed/sdk';
import { visualReferenceTime } from '../../../runtime/src/visual-reference-time.ts';
import type { Principal } from '../principal.ts';
import { recordOrganizationAffiliation } from './managed-affiliations.ts';

export default definePlugin({
  inject: ['publishingDatabase','publishingDataAccess'],
  operations: defineOperations<Principal>()(ctx => {
    const pool = ctx.publishingDatabase;
    const referenceTime = (now: Date) => visualReferenceTime() ?? now;
    return { ctx, pool, referenceTime };
  }, {
      recordOrganizationAffiliation: ({ ctx, pool, referenceTime }) => membershipOperation(({ path, body }, actor, now, key) => recordOrganizationAffiliation(ctx.publishingDataAccess, pool, actor,
          String(path.organizationId), body as Parameters<typeof recordOrganizationAffiliation>[4], key, referenceTime(now))),
    }),
});
