import type { OperationHandler } from '@fractalsynapse/treeseed/operations';
import { membershipOperation } from './operation.ts';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import { visualReferenceTime } from '../../../runtime/src/visual-reference-time.ts';
import type { Principal } from '../principal.ts';
import { createChamber, getManagedChamber, listManagedChambers, updateChamber } from './chamber-registry.ts';

export default definePlugin({
  mount() {},
  operations(ctx): Record<string, OperationHandler<Principal>> {
    const pool = ctx.teamseedPool;
    const config = ctx.teamseedConfig;
    const referenceTime = (now: Date) => visualReferenceTime() ?? now;
    return {
      listManagedChambers: membershipOperation(({ query }, actor, now) => listManagedChambers(ctx.publishingDataAccess, pool, actor, query, referenceTime(now), config.admissionConnections)),
      createChamber: membershipOperation(({ body }, actor, now, key) => createChamber(ctx.publishingDataAccess, pool, actor, body as Parameters<typeof createChamber>[3], key, referenceTime(now))),
      getManagedChamber: membershipOperation(({ path }, actor, now) => getManagedChamber(ctx.publishingDataAccess, pool, actor, String(path.chamberId), referenceTime(now), config.admissionConnections)),
      updateChamber: membershipOperation(({ path, body }, actor, now, key) =>
          updateChamber(ctx.publishingDataAccess, pool, actor, String(path.chamberId), body as Parameters<typeof updateChamber>[4], key, referenceTime(now), config.admissionConnections)),
    };
  },
});
