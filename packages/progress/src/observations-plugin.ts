import type { OperationHandler } from '@fractalsynapse/treeseed/operations';
import { participantOperation } from '../../runtime/src/operations.ts';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type { Principal } from '../../access/src/principal.ts';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import { getObservation, listObservations, recordObservation } from './observations.ts';

export default definePlugin({
  mount() {},
  operations(ctx): Record<string, OperationHandler<Principal>> {
    const pool = ctx.teamseedPool;
    const now = () => visualReferenceTime() ?? new Date();
    return {
      listObservations: participantOperation(({ path, query }, actor) => listObservations(ctx.publishingDataAccess, pool, actor, String(path.measureId), query, now())),
      getObservation: participantOperation(({ path }, actor) => getObservation(ctx.publishingDataAccess, pool, actor, String(path.measureId), String(path.observationId), now())),
      recordObservation: participantOperation(({ body, path }, actor, key, channel) =>
          recordObservation(ctx.publishingDataAccess, pool, actor, String(path.measureId), body as Parameters<typeof recordObservation>[4], key, now(), channel)),
    };
  },
});
