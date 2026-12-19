import { membershipOperation } from './operation.ts';
import { definePlugin, defineOperations } from '@fractalsynapse/treeseed/sdk';
import { unavailableRecord } from '../../../runtime/src/problem.ts';
import type { Principal } from '../principal.ts';
import { recordEligibility, saveAdmissionHolder } from './connected-admissions.ts';

export default definePlugin({
  inject: ['publishingDatabase','teamseedConfig','publishingDataAccess'],
  operations: defineOperations<Principal>()(ctx => {
    const pool = ctx.publishingDatabase;
    const config = ctx.teamseedConfig;
    return { ctx, pool, config };
  }, {
      saveChamberAdmissionHolder: ({ ctx, pool, config }) => membershipOperation(({ path, body }, actor, _now, key) =>
          saveAdmissionHolder(ctx.publishingDataAccess, pool, actor, String(path.chamberId), String(path.externalHolderId),
            body as Parameters<typeof saveAdmissionHolder>[5], key, config.admissionConnections)),
      recordChamberEligibility: ({ ctx, pool, config }) => ({ path, body, header }, actor, channel) => {
          if (!actor) throw unavailableRecord();
          return recordEligibility(ctx.publishingDataAccess, pool, actor, String(path.chamberId), body as Parameters<typeof recordEligibility>[4],
            channel, String(header['Idempotency-Key']), config.admissionConnections);
      },
    }),
});
