import type { OperationHandler } from '@fractalsynapse/treeseed/operations';
import { membershipOperation } from './operation.ts';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import { unavailableRecord } from '../../../runtime/src/problem.ts';
import type { Principal } from '../principal.ts';
import { recordEligibility, saveAdmissionHolder } from './connected-admissions.ts';

export default definePlugin({
  mount() {},
  operations(ctx): Record<string, OperationHandler<Principal>> {
    const pool = ctx.teamseedPool;
    const config = ctx.teamseedConfig;
    return {
      saveChamberAdmissionHolder: membershipOperation(({ path, body }, actor, _now, key) =>
          saveAdmissionHolder(ctx.publishingDataAccess, pool, actor, String(path.chamberId), String(path.externalHolderId),
            body as Parameters<typeof saveAdmissionHolder>[5], key, config.admissionConnections)),
      recordChamberEligibility: ({ path, body, header }, actor, channel) => {
          if (!actor) throw unavailableRecord();
          return recordEligibility(ctx.publishingDataAccess, pool, actor, String(path.chamberId), body as Parameters<typeof recordEligibility>[4],
            channel, String(header['Idempotency-Key']), config.admissionConnections);
      },
    };
  },
});
