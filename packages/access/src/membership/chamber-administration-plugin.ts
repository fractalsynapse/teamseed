import { membershipOperation } from './operation.ts';
import { definePlugin, defineOperations } from '@fractalsynapse/treeseed/sdk';
import { visualReferenceTime } from '../../../runtime/src/visual-reference-time.ts';
import type { Principal } from '../principal.ts';
import { createChamber, getManagedChamber, listManagedChambers, updateChamber } from './chamber-registry.ts';

export default definePlugin({
  inject: ['publishingDatabase','teamseedConfig','publishingDataAccess'],
  operations: defineOperations<Principal>()(ctx => {
    const pool = ctx.publishingDatabase;
    const config = ctx.teamseedConfig;
    const referenceTime = (now: Date) => visualReferenceTime() ?? now;
    return { ctx, pool, config, referenceTime };
  }, {
      listManagedChambers: ({ ctx, pool, config, referenceTime }) => membershipOperation(({ query }, actor, now) => listManagedChambers(ctx.publishingDataAccess, pool, actor, query, referenceTime(now), config.admissionConnections)),
      createChamber: ({ ctx, pool, referenceTime }) => membershipOperation(({ body }, actor, now, key) => createChamber(ctx.publishingDataAccess, pool, actor, body as Parameters<typeof createChamber>[3], key, referenceTime(now))),
      getManagedChamber: ({ ctx, pool, config, referenceTime }) => membershipOperation(({ path }, actor, now) => getManagedChamber(ctx.publishingDataAccess, pool, actor, String(path.chamberId), referenceTime(now), config.admissionConnections)),
      updateChamber: ({ ctx, pool, config, referenceTime }) => membershipOperation(({ path, body }, actor, now, key) =>
          updateChamber(ctx.publishingDataAccess, pool, actor, String(path.chamberId), body as Parameters<typeof updateChamber>[4], key, referenceTime(now), config.admissionConnections)),
    }),
});
