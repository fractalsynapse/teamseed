import type { OperationHandler } from '@fractalsynapse/treeseed/operations';
import { membershipOperation } from './operation.ts';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import { visualReferenceTime } from '../../../runtime/src/visual-reference-time.ts';
import type { Principal } from '../principal.ts';
import { recordOrganizationAffiliation } from './managed-affiliations.ts';

export default definePlugin({
  mount() {},
  operations(ctx): Record<string, OperationHandler<Principal>> {
    const pool = ctx.teamseedPool;
    const referenceTime = (now: Date) => visualReferenceTime() ?? now;
    return {
      recordOrganizationAffiliation: membershipOperation(({ path, body }, actor, now, key) => recordOrganizationAffiliation(ctx.publishingDataAccess, pool, actor,
          String(path.organizationId), body as Parameters<typeof recordOrganizationAffiliation>[4], key, referenceTime(now))),
    };
  },
});
